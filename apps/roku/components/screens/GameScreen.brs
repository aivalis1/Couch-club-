sub init()
    m.buttons = m.top.FindNode("buttons")
    m.buttons.ObserveField("pressedId", "onButton")
    m.status = m.top.FindNode("status")
end sub

sub focusIn(args = invalid as dynamic)
    m.buttons.callFunc("focusIn")
end sub

sub load()
    g = m.top.game
    m.top.FindNode("home").text = g.homeTeamName
    m.top.FindNode("away").text = g.awayTeamName
    m.top.FindNode("homeBadge").uri = AsStr(g.homeBadge)
    m.top.FindNode("awayBadge").uri = AsStr(g.awayBadge)
    score = "v"
    if g.homeScore <> invalid and g.awayScore <> invalid then score = AsStr(g.homeScore) + "  -  " + AsStr(g.awayScore)
    m.top.FindNode("score").text = score
    when = KickoffLabel(g.startsAt)
    if g.status = "live"
        when = "LIVE"
        if g.clock <> "" then when = when + " · " + g.clock
    else if g.status = "final"
        when = "Full time"
    end if
    m.top.FindNode("when").text = when
    where = g.leagueName
    if AsStr(g.venue) <> "" then where = where + " · " + g.venue
    m.top.FindNode("league").text = where
    if Arr(g.broadcasts).Count() > 0 then m.top.FindNode("channels").text = "On TV: " + JoinNames(g.broadcasts, 4)

    ' Your apps first.
    ids = []
    for each id in Arr(g.myApps)
        ids.Push(id)
    end for
    for each id in Arr(g.apps)
        if not Includes(ids, id) then ids.Push(id)
    end for
    list = []
    m.byId = {}
    for each id in ids
        s = ServiceById(id)
        if s <> invalid and list.Count() < 5
            m.byId[id] = s
            label = s.name
            if Includes(g.myApps, id) then label = "Watch on " + s.name
            list.Push({ id: id, text: label, primary: Includes(g.myApps, id) })
        end if
    end for
    if list.Count() = 0
        m.status.text = "We don't know which app has this game. Check your sports apps."
        list.Push({ id: "close", text: "Back" })
    end if
    m.buttons.buttons = list
end sub

sub onButton()
    id = m.buttons.pressedId
    if id = "close"
        m.top.GetScene().closeRequest = true
        return
    end if
    s = m.byId[id]
    if s = invalid then return
    if s.roku <> ""
        m.status.text = "Opening " + s.name + "…"
        RunTask("launch", { channelId: s.roku }, "onLaunch")
    else
        m.status.text = "Open " + s.name + " from your Roku home screen to watch."
    end if
end sub

sub onLaunch(e as object)
    if not e.GetData().ok then m.status.text = "Couldn't open it. Add the app from the Roku Channel Store, or open it from your Roku home screen."
end sub
