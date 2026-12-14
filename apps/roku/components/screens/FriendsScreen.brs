sub init()
    m.list = m.top.FindNode("list")
    m.list.ObserveField("itemSelected", "onSelect")
    m.message = m.top.FindNode("message")
    m.timer = m.top.FindNode("timer")
    m.timer.ObserveField("fire", "reload")
end sub

sub focusIn(args = invalid as dynamic)
    if m.list.content <> invalid and m.list.content.GetChildCount() > 0 then m.list.SetFocus(true) else m.top.SetFocus(true)
end sub

sub reload(args = invalid as dynamic)
    if m.list.content = invalid then m.message.text = "Loading the feed…"
    RunTask("feed", {}, "onFeed")
    m.timer.control = "start"
end sub

sub onFeed(e as object)
    r = e.GetData()
    if not r.ok
        if m.list.content = invalid then m.message.text = r.error
        return
    end if
    items = r.data.items
    if items.Count() = 0
        if r.data.friendCount = 0
            m.message.text = "No friends here yet. Add friends on your phone or at couchclubtv.com, and what they watch shows up here."
        else
            m.message.text = "Nothing from friends yet. When they post what they're watching, it shows up here."
        end if
        return
    end if
    m.message.text = ""
    focused = m.list.itemFocused
    content = CreateObject("roSGNode", "ContentNode")
    for each it in items
        n = content.CreateChild("ContentNode")
        n.AddFields({ payload: it })
    end for
    hadFocus = m.list.HasFocus()
    m.list.content = content
    if focused > 0 and focused < items.Count() then m.list.jumpToItem = focused
    if hadFocus or m.top.HasFocus() then m.list.SetFocus(true)
end sub

sub onSelect()
    n = m.list.content.GetChild(m.list.itemSelected)
    if n <> invalid then OpenItem({ type: "title", title: n.payload.title })
end sub
