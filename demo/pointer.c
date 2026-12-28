// Move the visible Mac pointer only. Chrome handles all clicks inside the demo.
#include <ApplicationServices/ApplicationServices.h>
#include <stdio.h>

int main(void) {
    char line[128];
    while (fgets(line, sizeof line, stdin)) {
        double x, y;
        if (sscanf(line, "%lf %lf", &x, &y) == 2) {
            CGError result = CGWarpMouseCursorPosition(CGPointMake(x, y));
            if (result != kCGErrorSuccess) {
                fprintf(stderr, "Mac pointer movement failed (Core Graphics error %d).\n", result);
                return 1;
            }
        } else {
            CGEventRef event = CGEventCreate(NULL);
            if (!event) {
                fprintf(stderr, "Could not read the Mac pointer position.\n");
                return 1;
            }
            CGPoint p = CGEventGetLocation(event);
            CFRelease(event);
            printf("%.1f %.1f\n", p.x, p.y);
            fflush(stdout);
        }
    }
}
