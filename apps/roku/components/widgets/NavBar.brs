sub init()
    m.top.focusable = true
    m.ids = ["home", "friends", "search", "saved", "profile"]
    labels = ["Home", "Friends", "Search", "Saved", "Profile"]
    m.tabs = []
    x = 0
    for i = 0 to m.ids.Count() - 1
        g = m.top.CreateChild("Group")
        g.translation = [x, 0]
        w = Len(labels[i]) * 17 + 64
        bg = g.CreateChild("Poster")
        bg.uri = "pkg:/images/pill.9.png"
        bg.width = w
        bg.height = 60
        l = g.CreateChild("Label")
        l.text = labels[i]
        l.width = w
        l.height = 60
        l.horizAlign = "center"
        l.vertAlign = "center"
        l.font = "font:SmallBoldSystemFont"
        m.tabs.Push({ bg: bg, label: l })
        x = x + w + 12
    end for
    m.index = 0
    m.top.ObserveField("focusedChild", "paint")
    paint()
end sub

sub focusIn(args = invalid as dynamic)
    m.top.SetFocus(true)
    paint()
end sub

sub paint()
    c = Colors()
    focused = m.top.HasFocus()
    for i = 0 to m.tabs.Count() - 1
        t = m.tabs[i]
        if i = m.index and focused
            t.bg.blendColor = c.accent
            t.label.color = c.onAccent
        else if i = m.index
            t.bg.blendColor = "0xFFFFFF26"
            t.label.color = c.text
        else
            t.bg.blendColor = "0xFFFFFF00"
            t.label.color = c.muted
        end if
    end for
end sub

sub go(i as integer)
    m.index = i
    paint()
    m.top.selected = m.ids[i]
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if key = "right" and m.index < m.tabs.Count() - 1
        go(m.index + 1)
        return true
    else if key = "left" and m.index > 0
        go(m.index - 1)
        return true
    else if key = "down" or key = "OK"
        m.top.enter = true
        return true
    else if key = "back" and m.index <> 0
        go(0)
        return true
    end if
    return false
end function
