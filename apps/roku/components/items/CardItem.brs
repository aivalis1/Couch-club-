sub init()
    m.poster = m.top.FindNode("poster")
    m.fallback = m.top.FindNode("fallback")
    m.fallbackText = m.top.FindNode("fallbackText")
    m.game = m.top.FindNode("game")
end sub

sub size()
    w = m.top.width
    h = m.top.height
    m.poster.width = w
    m.poster.height = h
    m.fallback.width = w
    m.fallback.height = h
    m.fallbackText.width = w - 24
    m.fallbackText.height = h - 24
    m.game.FindNode("gameBg").width = w
    m.game.FindNode("gameBg").height = h
    for each id in ["when", "league", "footer"]
        m.game.FindNode(id).width = w - 48
    end for
    m.game.FindNode("home").width = w - 200
    m.game.FindNode("away").width = w - 200
    m.game.FindNode("score").width = w - 48
end sub

sub show()
    c = m.top.itemContent
    if c = invalid then return
    isGame = c.cardType = "game"
    m.game.visible = isGame
    m.poster.visible = not isGame
    m.fallback.visible = not isGame
    if isGame
        g = c.payload
        when = m.game.FindNode("when")
        if g.status = "live"
            clock = ""
            if g.clock <> "" then clock = " · " + g.clock
            when.text = "● LIVE" + clock
            when.color = Colors().live
        else if g.status = "final"
            when.text = "Full time"
            when.color = Colors().muted
        else if g.status = "postponed"
            when.text = "Postponed"
            when.color = Colors().muted
        else
            when.text = KickoffLabel(g.startsAt)
            when.color = Colors().teal
        end if
        m.game.FindNode("league").text = g.leagueName
        m.game.FindNode("home").text = g.homeTeamName
        m.game.FindNode("away").text = g.awayTeamName
        score = "v"
        if g.homeScore <> invalid and g.awayScore <> invalid then score = AsStr(g.homeScore) + " - " + AsStr(g.awayScore)
        m.game.FindNode("score").text = score
        m.game.FindNode("footer").text = g.footer
    else
        m.fallbackText.text = c.title
        m.poster.uri = c.HDPosterUrl
    end if
end sub
