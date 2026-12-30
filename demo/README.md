# SpamBeacon demos

See the [marketing style guide](marketing/README.md) for shared colors, typography, and layouts.

From the repository root, run `node demo/recordings.mjs --help` or use `-h` for the available scenarios and switches. Choose `setup` for first use or choose `gmail`, `outlook`, `yahoo`, or `proton` for reporting. Choose `paste` to copy a Gmail original into SpamBeacon. Choose `batch` for multiple messages. Choose `spamcop` for the separate manual reporting flow. Every run requires a scenario. Use `all` with `--record` or `--clean`. The launcher looks in the macOS Playwright cache for Chrome for Testing. Set `DEMO_CHROME` to the executable path to use a different Chrome for Testing installation.

All `--record` scenarios, store screenshots, and README screenshots use `v1.0.0` in the temporary demo manifest. Manual and `--auto` runs use the current extension version.

## Refresh the GitHub README

Run `node demo/screenshots.mjs --readme` to update the three tracked WebPs in `docs/images/`. The review window uses `sample.eml`. Settings uses saved fictional keys, accepted terms, and simulated webmail grants. The store opening gets a play button only on the README copy. Neither `all` nor cleanup touches these files.

## Build the videos

From the project root, run `node demo/video.mjs all` to build both 1920 × 1080 H.264 videos at 30 fps. Use `tutorial` or `store` in place of `all` to build one. Chrome for Testing is needed only to generate missing inputs or refresh them. Put FFmpeg with libx264 and FFprobe on your PATH.

Each build reuses the highest numbered MOV with a matching JSON marker file for each required scenario. Missing pairs trigger recording, which moves the pointer and requires macOS screen recording access. Existing cards and overlays are reused. Only missing graphics are generated. Add `--rebuild` to record fresh takes and regenerate all graphics used by the selected videos. A combined build records shared scenarios once.

Run `node demo/screenshots.mjs all` to regenerate store and video graphics together. Use `node demo/screenshots.mjs --video` to refresh just the video graphics after editing artwork. The video generator renders and checks each movie before replacing its previous output in `demo/videos/tutorial.mp4` or `demo/videos/store.mp4`. Each build also copies the graphic named by `thumbnail` in its edit list to `demo/videos/store-thumbnail.png` or `demo/videos/tutorial-thumbnail.png`. Both currently use `store-opening.png`. Git ignores the MP4s and PNGs. See [Video edit lists](#video-edit-lists) for timing controls.

## Cleanup

Run `./demo/cleanup.sh` to clear all generated recordings, markers, screenshots, video graphics, both MP4s, and their thumbnails. Preview with `./demo/cleanup.sh --dry-run`. Music, edit lists, and YouTube upload notes are preserved.

Run these from the repository root. Remove `--dry-run` to perform the cleanup. Cleanup exits without launching the browser or regenerating assets.

| Preview command | Scope |
| --- | --- |
| `node demo/recordings.mjs gmail --clean --dry-run` | All Gmail takes. Substitute any scenario name. |
| `node demo/recordings.mjs all --clean --dry-run` | All scenarios’ numbered movies and markers |
| `node demo/screenshots.mjs --store --clean --dry-run` | Five store images and both promotional tiles |
| `node demo/screenshots.mjs --video --clean --dry-run` | Openings, endings, chapter cards, overlays, and preview sheets |
| `node demo/screenshots.mjs all --clean --dry-run` | All of the graphics groups above |
| `node demo/video.mjs tutorial --clean --dry-run` | Tutorial MP4 and thumbnail. Use `store` for the store pair or `all` for both pairs and the old shared thumbnail. |

All cleanup takes effect immediately without `--dry-run`. Recording cleanup includes orphaned movies and markers. Video cleanup leaves graphics, edit lists, and recordings intact.

## Store screenshots

Run `node demo/screenshots.mjs --store` to refresh all five screenshots and both promotional tiles. This uses headless Chrome for Testing with a disposable demo profile and simulated services. It captures the expanded Paste source panel, then imports the repository's fictional `sample.eml` through the current review page, waits for the import notice to clear, and leaves the message pending. For the batch view, it adds the fictional Proton voucher and waits for the notice and card highlights to clear. For the confirmation view, it selects Spam.org for the voucher and captures the dialog. For the results view, it checks that the demo blocks external connections, confirms the batch using simulated services, and captures two submitted messages. No reports leave the demo.

| Overlay | Store artwork (1280 × 800) |
| --- | --- |
| [Review queue](compositions/review.html) | `store/01-review.png` |
| [Add messages](compositions/add.html) | `store/02-add.png` |
| [Batch reporting](compositions/batch.html) | `store/03-batch.png` |
| [Confirm submission](compositions/confirm.html) | `store/04-confirm.png` |
| [Submission results](compositions/results.html) | `store/05-results.png` |

The generator keeps intermediate captures in memory. Each store run replaces the generated PNGs under `demo/screenshots/store/`, which Git ignores. Edit [store.css](compositions/store.css) for shared screenshot layout and [brand.css](marketing/brand.css) for marketing styles.

## API key setup

Run `node demo/recordings.mjs setup --auto` to rehearse or `node demo/recordings.mjs setup --record` to record a separate setup clip. Both use the same browser and popup dimensions as Gmail. The first recording is `demo/recordings/setup-001.mov`.

The walkthrough opens SpamBeacon from a blank page, accepts the first-use disclosure, and opens Settings. For each service it inserts a fictional key, selects **Remember on this device**, clicks **Save & Check Key**, and accepts the terms. It leaves webmail access unchecked and returns to an empty review queue.

For manual use, run `node demo/recordings.mjs setup` and use only the fictional keys printed by the launcher. Checks are simulated and the demo requests no real host permissions. The keys are stored in the disposable profile until the demo closes.

## Gmail

Run `node demo/recordings.mjs gmail` for manual control.

1. Open **Spam** and select **Delivery Notifications**.
2. Click the three dots beside the sender’s reply arrow and select **Show original**.
3. In the new tab, click **SpamBeacon Demo** in the toolbar. If needed, pin it from the Extensions menu.
4. Expand **Review original source** to inspect the captured message. Clicking the toolbar icon again on the original shows **Already added**.
5. Optionally select **Also submit to Spam.org**. Click **Submit Reports**, then **Confirm Submission**. The demo simulates successful responses for the selected services. No email leaves the demo. Prepare SpamCop is enabled. Clicking it displays a local demo notice and never opens a website.

Only the first spam message supports this walkthrough. The other rows are fictional scenery. The temporary extension starts configured, accepts Capture only from this run’s local original page, and disables live reporting. Opening the HTML file directly skips extension setup.

Quit the demo browser or press Ctrl+C in the terminal to remove the temporary profile and extension.

## Outlook

Run `node demo/recordings.mjs outlook` for manual control, add `--auto` for playback, or add `--record` to save a separate clip starting at `demo/recordings/outlook-001.mov`.

1. Select **Junk Email** and open the first message from **Rewards Desk**.
2. Use **…** in the message header, then **View → View message source**.
3. Leave the source dialog open and click the pinned **SpamBeacon Demo** icon. The source stays in the same tab.
4. Review the captured message and optionally select Spam.org. Submit and confirm to simulate reporting.

The inbox and remaining junk rows are fictional scenery. Only the local source dialog is used for Capture.

## Yahoo Mail

Run `node demo/recordings.mjs yahoo` for manual control. Add `--auto` for playback or `--record` to save a clip starting at `demo/recordings/yahoo-001.mov`.

1. Select **Spam** and open the first message from **Vacation Club**.
2. Click **…** in the toolbar above the subject and choose **View raw message**.
3. In the new dark source tab, click the pinned **SpamBeacon Demo** icon.
4. Review the original, optionally select Spam.org, then submit and confirm to simulate reporting.

Only the first spam message opens. All mailbox content is fictional.

## Paste source

Run `node demo/recordings.mjs paste` for a manual walkthrough. The inbox opens first and **Original Message** opens in the second tab. Recording waits for the second tab to load and gain focus. In **Original Message**, click **Copy to clipboard**. Close the **Original Message** tab with its **×** to return to **Inbox** before clicking the pinned **SpamBeacon Demo** icon. Expand **Paste source** and press ⌘V. The panel closes and one message appears in the queue.

With `--auto` or `--record`, playback simulates the clipboard in memory and sends a paste event to the focused field. It leaves the Mac clipboard untouched and stops with one pending message. Recordings start at `demo/recordings/paste-001.mov`.

## Proton Mail

Run `node demo/recordings.mjs proton` manually, add `--auto` for playback, or use `--record` for a movie starting at `demo/recordings/proton-001.mov`.

1. Open **Spam** and select the first message from **Prize Center**.
2. Under the sender details, click **… → Export → Save**.
3. Click the pinned **SpamBeacon Demo** icon. The queue opens empty.
4. Click **Import .eml → Choose files**, select **email.eml**, and click **Open**.
5. Review the original, optionally select Spam.org, then submit and confirm the simulated reports.

Both macOS file dialogs are simulated. Save writes only the fictional message inside the temporary demo extension. Open passes that file to the extension’s regular import handler. The demo leaves your Downloads folder untouched and removes the export when it exits.

## Batch reporting

Run `node demo/recordings.mjs batch` and click the pinned **SpamBeacon Demo** icon. Add `--auto` to rehearse or `--record` to record automatically. The recording starts with three pending fictional messages. Expand and collapse the first original, select Spam.org for the first and third messages, and confirm three Spamhaus and two Spam.org reports. After the simulated submissions, review the results and hover over both Dashboard links. The demo keeps those destinations offline.

## SpamCop

Run `node demo/recordings.mjs spamcop` and click the pinned **SpamBeacon Demo** icon. With `--auto` or `--record`, playback starts with the review window already open over the setup background. Recordings start at `demo/recordings/spamcop-001.mov`.

1. Click **Prepare SpamCop** on the queued Bonus Desk message.
2. In the prefilled tab, click **Process Spam** and wait seven seconds.
3. Check the message and recipient. Click **Send Spam Report(s) Now** to see the simulated receipt and cleared form.

The bundled page simulates a signed-in account. It uses only the fictional message, never reads credentials, and sends nothing. On the real site you must sign in, review the recipients, and send the report yourself. The SpamBeacon API queue stays separate.

## Playback and recording

| Command | Result |
| --- | --- |
| `node demo/recordings.mjs all --record` | Record setup, Gmail, Outlook, Yahoo, paste, Proton, batch, and SpamCop in sequence as eight separate movies |
| `node demo/recordings.mjs gmail` | Manual walkthrough |
| `node demo/recordings.mjs gmail --auto` | Automated walkthrough without recording |
| `node demo/recordings.mjs gmail --record` | Automated walkthrough with a silent 1920 × 1080 MOV |

Use Node 22+, Chrome for Testing, and Xcode Command Line Tools on macOS. Recording uses ScreenCaptureKit on macOS 15 or later. If prompted, grant the launching terminal or IDE permission in System Settings → Privacy & Security → Screen & System Audio Recording. Quit and reopen that app if macOS requests it, then rerun the command.

Both automated modes locate the pinned toolbar icon and move the Mac pointer. Leave the mouse and windows alone for about up to a minute per scenario. Only the demo receives clicks. The browser is centered at 1920 × 1080 or scaled down to fit the display at 16:9. Allow at least 775 points of height for the review window.

Both automated modes hold the final result for about three seconds and close the demo automatically. Recording includes the demo browser, its popup, and the pointer. It starts before the first action and saves the movie before the browser closes. Ctrl+C during playback cancels the take. An interruption or error stops the batch and preserves completed movies. Run an individual scenario to retake it. Manual mode stays open until you quit.

### Recording markers

Each completed recording saves a matched pair in `demo/recordings/`, such as `gmail-001.mov` and `gmail-001.json`. Both videos use the same timing data. Manual runs and `--auto` leave no files. Older movies keep their original names and need a new take to get markers.

The JSON contains `scenario`, `unit` (seconds), and a `markers` object mapping names to times. `start` is zero. Playback uses elapsed time from recorder readiness, rounded to milliseconds. Action markers include the pointer approach. State markers such as `queued` and `results` follow the corresponding UI checks. `end` is the finalized movie duration. Check timing against the footage before making frame-level cuts.

| Scenario | Markers between start and end |
| --- | --- |
| Setup | open-extension, first-use, accept, settings, spamhaus, spamorg, done, ready |
| Gmail, Outlook, Yahoo | open-spam, open-message, open-menu, show-original, source-visible, capture, then the shared reporting sequence |
| Paste | copy, close-original, open-extension, open-paste, paste, queued |
| Proton | open-spam, open-message, open-menu, export, save, open-extension, import, choose-file, select-file, open-file, then the shared reporting sequence |
| Batch | review, select-services, select-last, confirm, submit, results, dashboard, overview |
| SpamCop | prepare, prefilled, process, delay, review, submit, results |

The shared reporting sequence is `queued`, `review`, `select-services`, `confirm`, `submit`, and `results`. For example, use `start` through `end` for a full Gmail walkthrough or `open-message` through `review` for a capture highlight.

Each scenario starts at 001 and increments the highest remaining MOV or JSON number. Delete both files of the newest take to reuse its number. Earlier gaps stay empty.

Walkthroughs live in `scenarios/`. Register new scenario modules in `cli.mjs`. Adjust shared review pauses in `play.mjs` and pointer motion in `motion.mjs`. Run `node --test demo/record.test.mjs` to check file numbering and command validation.

## Video edit lists

[The tutorial](video/tutorial.json) and [the store video](video/store.json) have separate edit lists. All times are in seconds. Keep audio files in the Git-ignored `demo/music/` directory. Set each edit list’s `musicFile` to the filename alone, or leave it `null` for no assignment. Both videos can reference the same file. Set `musicGainDb` per video to adjust the level (default −6 dB). The encoder trims music to fit, crossfades repeats for up to three seconds, and fades in for one second and out for three. A missing assigned file stops the build before recording. Set `musicFile` to `null` to build without music.

- Play scenes in order. Resolve image paths under `demo/screenshots/video/`. Use one matching MOV and JSON take per recording throughout a build.
- Show still images for `duration`. Play each recording clip at normal speed from its named `from` marker up to the exclusive `to` marker or for the specified `duration`. Join clips with the `action` transition. If the video stream ends before its final marker, hold the last frame to that marker. A clip's `holdUntil` extends it to that total length by freezing its last frame.
- Overlay times start at the beginning of the scene. Each overlay's duration includes both fades. Place transparent PNGs over the full frame.
- Use `opening` to enter the first scene, `closing` to enter the last, and `scene` for other changes unless a scene specifies its incoming `transition`. Apply `end` inside the final scene. Crossfade from the outgoing final frame over the beginning of the incoming scene. All transitions fit within the scene budgets.
