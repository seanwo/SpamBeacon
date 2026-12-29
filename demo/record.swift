import AppKit
import ScreenCaptureKit
import AVFoundation

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

final class Recorder: NSObject, SCRecordingOutputDelegate, SCStreamDelegate {
    @MainActor private var stream: SCStream?
    let file = URL(fileURLWithPath: CommandLine.arguments[6])

    @MainActor func start() async throws {
        let args = CommandLine.arguments
        let pid = Int32(args[1])!
        let rect = CGRect(x: Int(args[2])!, y: Int(args[3])!, width: Int(args[4])!, height: Int(args[5])!)
        let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        guard let screen = content.displays.first(where: { $0.frame.contains(rect) }),
              let app = content.applications.first(where: { $0.processID == pid }) else {
            fail("Keep the demo browser fully visible on one display.")
        }
        // Include future popup windows from this browser, excluding other apps.
        let filter = SCContentFilter(display: screen, including: [app], exceptingWindows: [])
        let options = SCStreamConfiguration()
        options.sourceRect = rect.offsetBy(dx: -screen.frame.minX, dy: -screen.frame.minY)
        options.width = 1920
        options.height = 1080
        options.minimumFrameInterval = CMTime(value: 1, timescale: 60)
        options.showsCursor = true
        options.capturesAudio = false
        let config = SCRecordingOutputConfiguration()
        config.outputURL = file
        config.outputFileType = .mov
        config.videoCodecType = .h264
        let capture = SCStream(filter: filter, configuration: options, delegate: self)
        stream = capture
        try capture.addRecordingOutput(SCRecordingOutput(configuration: config, delegate: self))
        try await capture.startCapture()
    }

    func recordingOutputDidStartRecording(_ output: SCRecordingOutput) {
        FileHandle.standardOutput.write(Data("ready\n".utf8))
        DispatchQueue.global().async {
            _ = readLine()
            Task { @MainActor in
                do { try await self.stream?.stopCapture() }
                catch { fail(error.localizedDescription) }
            }
        }
    }

    func recordingOutputDidFinishRecording(_ output: SCRecordingOutput) {
        Task {
            do {
                let asset = AVURLAsset(url: file)
                let duration = try await asset.load(.duration).seconds
                guard let track = try await asset.loadTracks(withMediaType: .video).first,
                      try await track.load(.naturalSize) == CGSize(width: 1920, height: 1080),
                      duration.isFinite, duration > 0 else {
                    fail("The recording did not produce a valid 1920 × 1080 video.")
                }
                try String(duration).write(to: file.appendingPathExtension("duration"), atomically: true, encoding: .utf8)
                exit(0)
            } catch { fail(error.localizedDescription) }
        }
    }

    func recordingOutput(_ output: SCRecordingOutput, didFailWithError error: Error) {
        fail(error.localizedDescription)
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        fail(error.localizedDescription)
    }
}

// ScreenCaptureKit creates an AppKit status item on the main queue.
// Keep the process's main thread running the AppKit event loop.
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let recorder = Recorder()
Task { @MainActor in
    do { try await recorder.start() }
    catch let error as SCStreamError where error.code == .userDeclined {
        fail("Screen capture was denied. Check Screen & System Audio Recording permission for your terminal or IDE.")
    }
    catch { fail(error.localizedDescription) }
}
app.run()
