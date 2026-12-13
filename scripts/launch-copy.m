#import <Foundation/Foundation.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    @autoreleasepool {
        NSURL *url = [NSBundle.mainBundle URLForResource:@"focus-planner" withExtension:@"scpt"];
        if (url) {
            NSAppleScript *focus = [[NSAppleScript alloc] initWithContentsOfURL:url error:nil];
            if ([focus executeAndReturnError:nil].booleanValue) return 0;
        }
    }
    // First launch, or Chrome automation is unavailable. Keep the same
    // origin/profile; the browser queues duplicates behind the current editor.
    execl("/usr/bin/open", "open", "-n", "-b", "com.google.Chrome", "--args",
          "--profile-directory=Default", "--app=http://127.0.0.1:5186/", (char *)0);
    perror("open Google Chrome");
    return 1;
}
