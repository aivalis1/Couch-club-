sub init()
    m.bg = m.top.FindNode("bg")
    m.label = m.top.FindNode("label")
    m.top.focusable = true
    m.top.ObserveField("focusedChild", "paint")
    paint()
end sub

sub layout()
    w = Len(m.top.text) * 17 + 72
    if w < 160 then w = 160
    m.bg.width = w
    m.label.width = w
    m.label.text = m.top.text
    m.top.width = w
end sub

sub paint()
    c = Colors()
    if m.top.HasFocus()
        m.bg.blendColor = c.accent
        m.label.color = c.onAccent
    else if m.top.on
        m.bg.blendColor = "0x3FD6B240"
        m.label.color = c.teal
    else
        m.bg.blendColor = "0xFFFFFF22"
        m.label.color = c.text
    end if
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if press and key = "OK"
        m.top.pressed = true
        return true
    end if
    return false
end function
