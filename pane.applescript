-- Never send to a current/focused session. Match the specific pane each time.
on run argv
    set {win, ti, guid, device, proc, modeName, payload, expected} to argv
    if application id "com.googlecode.iterm2" is not running then error "iTerm2 is closed"
    if (do shell script "TZ=UTC LC_ALL=C /bin/ps -p " & (proc as integer) & " -o tty=,pgid=,tpgid=,lstart=,comm= | /usr/bin/awk '{$1=$1; print}'") is not (item 9 of argv) then error "Process changed"
    tell application id "com.googlecode.iterm2"
        set s to session id guid of tab (ti as integer) of window id (win as integer)
        if (unique ID of s is not guid) or (tty of s is not device) or (is at shell prompt of s) then error "Pane changed or at shell"
        set visibleText to contents of s
    end tell
    if modeName is "screen" then return visibleText
    set screenLines to paragraphs of visibleText
    set foundBox to false
    set bottomRule to 0
    repeat with i from (count screenLines) - 1 to 2 by -1
        if item i of screenLines starts with "❯" and item (i - 1) of screenLines starts with "────" then
            set boxLines to {}
            repeat with j from i to count screenLines
                set ln to item j of screenLines
                if ln starts with "────" then
                    set bottomRule to j
                    set foundBox to true
                    exit repeat
                end if
                set end of boxLines to ln
            end repeat
            exit repeat
        end if
    end repeat
    if not foundBox then error "Claude input box not visible"
    -- Claude can report idle while a first-run dialog covers the prompt.
    set footerRows to 0
    repeat with k from (bottomRule + 1) to count screenLines
        set footer to item k of screenLines
        if footer contains "────" or footer contains "❯" or footer contains "to confirm" or footer contains "esc to" or footer contains "enter to" or footer contains "to select" then error "Dialog or menu below input"
        if (count words of footer) > 0 then set footerRows to footerRows + 1
    end repeat
    if footerRows > 3 then error "Unrecognized footer"
    set AppleScript's text item delimiters to linefeed
    set boxText to boxLines as text
    if modeName is "read" then return boxText
    considering case, diacriticals, punctuation, white space
        if boxText is not expected then error "Input changed"
    end considering
    tell application id "com.googlecode.iterm2"
        if modeName is "stage" then
            tell s to write text payload newline no
        else if modeName is "submit" then
            tell s to write text (ASCII character 13) newline no
        else
            error "Unsupported mode"
        end if
    end tell
end run
