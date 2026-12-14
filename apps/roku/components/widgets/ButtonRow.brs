sub init()
    m.top.focusable = true
    m.items = []
end sub

sub build()
    ' Keep focus on the same button when labels change (Save -> Saved).
    hadFocus = m.top.IsInFocusChain()
    m.top.RemoveChildrenIndex(m.top.GetChildCount(), 0)
    m.items = []
    x = 0
    for each b in m.top.buttons
        btn = m.top.CreateChild("Btn")
        btn.id = b.id
        btn.text = b.text
        if b.primary = true then btn.primary = true
        if b.on = true then btn.on = true
        btn.translation = [x, 0]
        btn.ObserveField("pressed", "onPressed")
        x = x + btn.width + 20
        m.items.Push(btn)
    end for
    if m.top.focusIndex >= m.items.Count() then m.top.focusIndex = 0
    if hadFocus then focusIn()
end sub

sub focusIn(args = invalid as dynamic)
    if m.items.Count() > 0 then m.items[m.top.focusIndex].SetFocus(true)
end sub

sub onPressed(e as object)
    m.top.pressedId = e.GetRoSGNode().id
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if key = "right" and m.top.focusIndex < m.items.Count() - 1
        m.top.focusIndex = m.top.focusIndex + 1
        focusIn()
        return true
    else if key = "left" and m.top.focusIndex > 0
        m.top.focusIndex = m.top.focusIndex - 1
        focusIn()
        return true
    end if
    return false
end function
