sub init()
    m.buttons = m.top.FindNode("buttons")
    m.buttons.buttons = [{ id: "signout", text: "Sign out of this TV" }]
    m.buttons.ObserveField("pressedId", "onButton")
end sub

sub focusIn(args = invalid as dynamic)
    m.buttons.callFunc("focusIn")
end sub

sub reload(args = invalid as dynamic)
    p = m.global.profile
    name = "Your account"
    serviceIds = []
    if IsAA(p)
        if AsStr(p.displayName) <> "" then name = p.displayName
        for each id in Arr(p.myServices)
            s = ServiceById(id)
            if s <> invalid then serviceIds.Push(s.name)
        end for
        m.top.FindNode("avatar").uri = AsStr(p.avatarUrl)
    end if
    m.top.FindNode("name").text = name
    if serviceIds.Count() > 0
        m.top.FindNode("services").text = "My services: " + JoinNames(serviceIds, 8)
    else
        m.top.FindNode("services").text = "No services ticked yet. Tick yours under My services on your phone, and Watch picks them first."
    end if
end sub

sub onButton()
    if m.buttons.pressedId = "signout" then m.top.signOut = true
end sub
