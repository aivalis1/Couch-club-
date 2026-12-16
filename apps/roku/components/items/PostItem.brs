sub show()
    c = m.top.itemContent
    if c = invalid then return
    p = c.payload
    t = p.title
    m.top.FindNode("poster").uri = PosterUrl(t.posterPath, "w185")
    m.top.FindNode("titleName").text = t.name
    if p.type = "loves"
        m.top.FindNode("avatar").uri = ""
        m.top.FindNode("who").text = p.lead
        m.top.FindNode("when").text = TimeAgo(p.createdAt)
        m.top.FindNode("text").text = "Friends loved it. Press OK to see where to watch."
        return
    end if
    m.top.FindNode("avatar").uri = AsStr(p.author.avatarUrl)
    action = " posted"
    if p.watching and p.recommend
        action = " is watching and recommends"
    else if p.watching
        action = " is watching"
    else if p.recommend
        action = " recommends"
    end if
    name = p.author.name
    if p.mine then name = "You"
    if p.mine and p.watching and not p.recommend then action = " are watching"
    m.top.FindNode("who").text = name + action
    audience = "Friends"
    if p.isPublic then audience = "Public"
    m.top.FindNode("when").text = TimeAgo(p.createdAt) + " · " + audience
    text = ""
    if p.headline <> "" then text = p.headline
    if p.body <> ""
        if text <> "" then text = text + " — "
        text = text + p.body
    end if
    counts = []
    if p.likes > 0
        if p.likes = 1 then counts.Push("1 like") else counts.Push(p.likes.ToStr() + " likes")
    end if
    if p.comments > 0
        if p.comments = 1 then counts.Push("1 comment") else counts.Push(p.comments.ToStr() + " comments")
    end if
    if counts.Count() > 0
        if text <> "" then text = text + "   "
        text = text + "♥ " + JoinNames(counts, 2).Replace(" and ", " · ")
    end if
    m.top.FindNode("text").text = text
end sub
