-- Never navigate or reload the original tab: it may be timing a task or editing a form.
if application id "com.google.Chrome" is not running then return false
set plannerURL to "http://127.0.0.1:5186/"
set bestRank to 3
set bestID to 0
tell application id "com.google.Chrome"
    repeat with w in windows
        try
            if mode of w is "normal" then
                set candidates to (tabs of w whose URL starts with plannerURL)
                repeat with t in candidates
                    set address to URL of t
                    if address is plannerURL or address is plannerURL & "index.html" or address starts with plannerURL & "#" or address starts with plannerURL & "?" then
                        -- Older builds gave waiting windows the same title as the
                        -- editor. Prefer a timer, then the oldest non-waiting tab.
                        set caption to title of t
                        set priority to 1
                        if caption contains " · " and caption contains ":" then set priority to 0
                        if caption is "学习计划 · 等待接续" then set priority to 2
                        set tabID to id of t
                        if priority < bestRank or (priority = bestRank and (tabID as real) < (bestID as real)) then
                            set bestRank to priority
                            set bestID to tabID
                            set bestWindow to contents of w
                        end if
                    end if
                end repeat
            end if
        end try
    end repeat
    if bestRank = 3 then return false
    set tabIDs to id of tabs of bestWindow
    repeat with n from 1 to count of tabIDs
        if item n of tabIDs = bestID then
            if URL of tab n of bestWindow does not start with plannerURL then return false
            if active tab index of bestWindow is not n then set active tab index of bestWindow to n
            if minimized of bestWindow then set minimized of bestWindow to false
            if index of bestWindow is not 1 then set index of bestWindow to 1
            activate
            return true
        end if
    end repeat
end tell
return false
