' One request to the backend, run off the UI thread.
' request: {op, id, params}; response: {op, id, ok, data, error}.

sub init()
    m.top.functionName = "execute"
end sub

sub execute()
    req = m.top.request
    result = invalid
    err = ""
    op = AsStr(req.op)
    p = req.params
    if p = invalid then p = {}
    if op = "restore" then
        result = { signedIn: RefreshSession() }
    else if op = "tvStart" then
        result = OpTvStart()
    else if op = "tvPoll" then
        result = OpTvPoll(p)
    else if op = "emailStart" then
        result = OpEmailStart(p)
    else if op = "emailVerify" then
        result = OpEmailVerify(p)
    else if op = "signOut" then
        HttpRequest("POST", Config().supabaseUrl + "/auth/v1/logout", {})
        ClearSession()
        result = {}
    else if op = "home" then
        result = OpHome()
    else if op = "rowPicks" then
        result = OpRowPicks(p)
    else if op = "trending" then
        result = OpTrending(p)
    else if op = "live" then
        result = OpLive(p)
    else if op = "feed" then
        result = OpFeed()
    else if op = "titleInfo" then
        result = OpTitleInfo(p)
    else if op = "mark" then
        result = OpMark(p)
    else if op = "post" then
        result = OpPost(p)
    else if op = "search" then
        result = OpSearch(p)
    else if op = "casts" then
        result = OpCasts(p)
    else if op = "launch" then
        result = OpLaunch(p)
    else if op = "library" then
        result = { library: FetchLibrary() }
    end if
    if IsAA(result) and result.error <> invalid then
        err = AsStr(result.error)
        result = invalid
    end if
    if result = invalid and err = "" then err = "Couldn't reach Couch Club. Check the internet connection and try again."
    m.top.response = { op: op, id: AsStr(req.id), ok: result <> invalid, data: result, error: err }
end sub

' ---------- Sign-in ----------

function OpTvStart() as dynamic
    r = Fn("tv-link", { action: "start" }, false)
    if not r.ok or not IsAA(r.data) then return invalid
    return { code: AsStr(r.data.code), secret: AsStr(r.data.secret) }
end function

function OpTvPoll(p as object) as dynamic
    r = Fn("tv-link", { action: "poll", code: p.code, secret: p.secret }, false)
    if not r.ok or not IsAA(r.data) then return invalid
    status = AsStr(r.data.status)
    if status = "approved" and AsStr(r.data.tokenHash) <> ""
        v = HttpRequest("POST", Config().supabaseUrl + "/auth/v1/verify", { type: "magiclink", token_hash: r.data.tokenHash }, {}, false)
        if not v.ok or not SaveSession(v.data) then return { error: "The sign-in didn't go through. Try the new code." }
        return { status: "signedIn" }
    end if
    return { status: status }
end function

function OpEmailStart(p as object) as dynamic
    r = HttpRequest("POST", Config().supabaseUrl + "/auth/v1/otp", { email: p.email, create_user: true }, {}, false)
    if r.ok then return { sent: true }
    if r.code = 429 then return { error: "Too many codes asked for. Wait a minute and try again." }
    return { error: "We couldn't send a code to that email. Check it and try again." }
end function

function OpEmailVerify(p as object) as dynamic
    r = HttpRequest("POST", Config().supabaseUrl + "/auth/v1/verify", { type: "email", email: p.email, token: p.token }, {}, false)
    if r.ok and SaveSession(r.data) then return { status: "signedIn" }
    return { error: "That code didn't work. Check the newest email and try again." }
end function

' ---------- Home ----------

function FetchLibrary() as object
    me = MyId()
    lib = {}
    if me = "" then return lib
    r = Rest("library_entries?select=" + Esc("title_id,saved,favorite,status,updated_at,titles(id,kind,name,year,poster_path,backdrop_path,external_ids(provider,external_id))") + "&user_id=eq." + me + "&order=updated_at.desc")
    if not r.ok then return lib
    order = 0
    for each row in Arr(r.data)
        t = FromTitleRow(row.titles)
        if t <> invalid
            status = AsStr(row.status)
            lib[RefKey(t)] = { title: t, titleId: AsStr(row.title_id), saved: row.saved = true, loved: row.favorite = true, notForMe: status = "gave_up", watching: status = "watching", watched: status = "watched", order: order }
            order = order + 1
        end if
    end for
    return lib
end function

function OpHome() as dynamic
    me = MyId()
    board = Rest("categories?select=" + Esc("id,name,position,shelves(id,name,position,rules,shelf_items(position,added_at,titles(id,kind,name,year,poster_path,backdrop_path,external_ids(provider,external_id))))") + "&order=position.asc")
    if not board.ok then return invalid
    prof = Rest("profiles?select=" + Esc("id,display_name,avatar_url,country,my_services,share_loves") + "&id=eq." + me)
    profile = { displayName: "", country: "US", myServices: [] }
    if prof.ok and Arr(prof.data).Count() > 0
        d = prof.data[0]
        profile = { displayName: AsStr(d.display_name), country: AsStr(d.country), myServices: Arr(d.my_services), avatarUrl: AsStr(d.avatar_url) }
        if profile.country = "" then profile.country = "US"
    end if
    follows = []
    f = Rest("team_follows?select=" + Esc("team_external_id,name,short_name,sport") + "&order=created_at.asc")
    if f.ok
        for each t in Arr(f.data)
            follows.Push({ id: AsStr(t.team_external_id), name: AsStr(t.name), shortName: AsStr(t.short_name), sport: AsStr(t.sport) })
        end for
    end if

    rows = []
    cats = Arr(board.data)
    cats.SortBy("position")
    for each c in cats
        shelves = Arr(c.shelves)
        shelves.SortBy("position")
        for each s in shelves
            items = Arr(s.shelf_items)
            items.SortBy("position")
            seeds = []
            for each it in items
                t = FromTitleRow(it.titles)
                if t <> invalid then seeds.Push(t)
            end for
            rows.Push({ id: AsStr(s.id), name: AsStr(s.name), categoryName: AsStr(c.name), seeds: seeds, live: ParseRules(s.rules) })
        end for
    end for
    return { rows: rows, profile: profile, follows: follows, library: FetchLibrary() }
end function

function OpRowPicks(p as object) as dynamic
    seeds = []
    for each t in Arr(p.seeds)
        seeds.Push({ kind: t.kind, externalId: t.externalId })
    end for
    r = Fn("row-suggestions", { seeds: seeds, exclude: Arr(p.exclude), shown: [], round: 0 })
    if not r.ok or not IsAA(r.data) then return invalid
    out = []
    for each x in Arr(r.data.results)
        out.Push(FromSearchResult(x))
    end for
    return { titles: out }
end function

function OpTrending(p as object) as dynamic
    body = {}
    if Arr(p.services).Count() > 0 then body = { services: p.services, country: p.country }
    r = Fn("trending", body)
    if not r.ok or not IsAA(r.data) then return invalid
    movies = []
    shows = []
    for each x in Arr(r.data.movies)
        movies.Push(FromSearchResult(x))
    end for
    for each x in Arr(r.data.shows)
        shows.Push(FromSearchResult(x))
    end for
    if movies.Count() = 0 and shows.Count() = 0
        for each x in Arr(r.data.results)
            if x.kind = "movie" then movies.Push(FromSearchResult(x)) else shows.Push(FromSearchResult(x))
        end for
    end if
    return { movies: movies, shows: shows }
end function

function OpLive(p as object) as dynamic
    rules = p.rules
    r = Fn("sports", { action: "live", leagues: LeaguesToFetch(rules), until: EndOfTomorrow() })
    if not r.ok or not IsAA(r.data) then return invalid
    myServices = Arr(p.myServices)
    ranked = RankGames(r.data, rules, myServices, myServices.Count() > 0)
    ' With services ticked, fall back to every game when none are on your apps.
    if ranked.Count() = 0 and myServices.Count() > 0 then ranked = RankGames(r.data, rules, myServices, false)
    games = []
    liveCount = 0
    for each x in ranked
        g = x.game
        if g.status = "live" then liveCount = liveCount + 1
        names = []
        for each id in x.apps
            s = ServiceById(id)
            if s <> invalid then names.Push(s.name)
        end for
        games.Push({
            externalId: AsStr(g.externalId), homeTeamName: AsStr(g.homeTeamName), awayTeamName: AsStr(g.awayTeamName),
            homeBadge: AsStr(g.homeBadge), awayBadge: AsStr(g.awayBadge), homeScore: g.homeScore, awayScore: g.awayScore,
            status: AsStr(g.status), clock: AsStr(g.clock), startsAt: AsStr(g.startsAt), leagueName: AsStr(g.leagueName),
            venue: AsStr(g.venue), broadcasts: Arr(g.broadcasts), footer: GameFooter(x), apps: x.apps, myApps: x.myApps, appNames: names
        })
    end for
    return { games: games, liveCount: liveCount }
end function

' ---------- Friends ----------

function People(ids as object) as object
    out = {}
    if ids.Count() = 0 then return out
    r = Rest("profiles?select=id,display_name,username,avatar_url&id=" + Esc(InList(ids)))
    for each p in Arr(r.data)
        name = AsStr(p.display_name)
        if name = "" and AsStr(p.username) <> "" then name = "@" + p.username
        if name = "" then name = "Couch Club member"
        out[AsStr(p.id)] = { id: AsStr(p.id), name: name, avatarUrl: AsStr(p.avatar_url) }
    end for
    return out
end function

function OpFeed() as dynamic
    me = MyId()
    fr = Rest("friendships?select=requester_id,addressee_id,status")
    if not fr.ok then return invalid
    friends = {}
    for each f in Arr(fr.data)
        if f.status = "accepted"
            if f.requester_id = me then friends[AsStr(f.addressee_id)] = true else friends[AsStr(f.requester_id)] = true
        end if
    end for
    r = Rest("posts?select=" + Esc("id,author_id,visibility,watching,recommend,headline,body,created_at,titles(id,kind,name,year,poster_path,backdrop_path,external_ids(provider,external_id)),post_likes(user_id),post_comments(id)") + "&order=created_at.desc&limit=60")
    if not r.ok then return invalid
    rows = []
    authorIds = []
    for each row in Arr(r.data)
        a = AsStr(row.author_id)
        if a = me or friends.DoesExist(a)
            rows.Push(row)
            if not Includes(authorIds, a) then authorIds.Push(a)
        end if
    end for

    ' Friends' loves from the last two weeks, one card per title.
    loves = []
    lr = Rpc("friend_loves", { p_days: 14 })
    if lr.ok and Arr(lr.data).Count() > 0
        titleIds = []
        for each l in lr.data
            if not Includes(titleIds, AsStr(l.title_id)) then titleIds.Push(AsStr(l.title_id))
            if not Includes(authorIds, AsStr(l.user_id)) then authorIds.Push(AsStr(l.user_id))
        end for
        tr = Rest("titles?select=" + Esc("id,kind,name,year,poster_path,backdrop_path,external_ids(provider,external_id)") + "&id=" + Esc(InList(titleIds)))
        byId = {}
        for each t in Arr(tr.data)
            pt = FromTitleRow(t)
            if pt <> invalid then byId[AsStr(t.id)] = pt
        end for
        groups = {}
        order = []
        for each l in lr.data
            tid = AsStr(l.title_id)
            if byId.DoesExist(tid)
                if not groups.DoesExist(tid)
                    groups[tid] = { title: byId[tid], userIds: [], latest: AsStr(l.loved_at) }
                    order.Push(tid)
                end if
                g = groups[tid]
                if not Includes(g.userIds, AsStr(l.user_id)) then g.userIds.Push(AsStr(l.user_id))
                if AsStr(l.loved_at) > g.latest then g.latest = AsStr(l.loved_at)
            end if
        end for
        for each tid in order
            loves.Push(groups[tid])
        end for
    end if

    who = People(authorIds)
    posts = []
    top = {}
    topOrder = []
    for each row in rows
        t = FromTitleRow(row.titles)
        a = who[AsStr(row.author_id)]
        if t <> invalid and a <> invalid
            likes = Arr(row.post_likes)
            liked = false
            for each l in likes
                if l.user_id = me then liked = true
            end for
            posts.Push({
                type: "post", id: AsStr(row.id), author: a, mine: row.author_id = me, title: t, watching: row.watching = true,
                recommend: row.recommend = true, headline: AsStr(row.headline), body: AsStr(row.body), createdAt: AsStr(row.created_at),
                likes: likes.Count(), likedByMe: liked, comments: Arr(row.post_comments).Count(), isPublic: row.visibility = "public"
            })
            if row.author_id <> me
                k = RefKey(t)
                if not top.DoesExist(k)
                    top[k] = { title: t, people: {} }
                    topOrder.Push(k)
                end if
                top[k].people[AsStr(row.author_id)] = true
            end if
        end if
    end for

    ' Mix in the loves cards: never two in a row, at most six.
    items = []
    loveCards = []
    for each g in loves
        names = []
        for each id in g.userIds
            if who.DoesExist(id) then names.Push(who[id].name)
        end for
        if names.Count() > 0 and loveCards.Count() < 6 then loveCards.Push({ type: "loves", id: "loves:" + RefKey(g.title), title: g.title, lead: JoinNames(names, 1) + " loved " + g.title.name, createdAt: g.latest })
    end for
    li = 0
    lastWasLove = true
    for each post in posts
        if li < loveCards.Count() and not lastWasLove and loveCards[li].createdAt > post.createdAt
            items.Push(loveCards[li])
            li = li + 1
        end if
        items.Push(post)
        lastWasLove = false
    end for
    while li < loveCards.Count()
        if items.Count() = 0 or items[items.Count() - 1].type <> "loves" then items.Push(loveCards[li])
        li = li + 1
    end while

    ' Popular with friends: most friends first.
    popular = []
    for each k in topOrder
        popular.Push({ title: top[k].title, n: top[k].people.Count() })
    end for
    popular.SortBy("n", "r")
    titles = []
    for each x in popular
        if titles.Count() < 20 then titles.Push(x.title)
    end for
    return { items: items, popular: titles, friendCount: friends.Count() }
end function

' ---------- Titles ----------

function OpTitleInfo(p as object) as dynamic
    r = Fn("title-info", { kind: p.kind, externalId: p.externalId, country: p.country })
    if not r.ok or not IsAA(r.data) then return invalid
    return r.data
end function

function ImportTitle(t as object) as string
    r = Fn("catalog-import", { kind: t.kind, externalId: t.externalId })
    if r.ok and IsAA(r.data) then return AsStr(r.data.titleId)
    return ""
end function

' Save, Loved it, Not for me, or Watching: one library row per title.
function OpMark(p as object) as dynamic
    me = MyId()
    titleId = ImportTitle(p.title)
    if titleId = "" or me = "" then return invalid
    row = { user_id: me, title_id: titleId, updated_at: IsoNow() }
    mark = p.mark
    for each k in mark
        row[k] = mark[k]
    end for
    r = RestWrite("POST", "library_entries?on_conflict=user_id,title_id", row, "resolution=merge-duplicates,return=minimal")
    if not r.ok then return invalid
    ' Loved it from a row teaches that row.
    if AsStr(p.rowId) <> "" and mark.favorite <> invalid
        if mark.favorite = true
            Rpc("add_to_shelf", { p_shelf: p.rowId, p_title: titleId })
        else
            RestWrite("DELETE", "shelf_items?shelf_id=eq." + p.rowId + "&title_id=eq." + titleId, invalid)
        end if
    end if
    return { library: FetchLibrary() }
end function

function IsoNow() as string
    d = CreateObject("roDateTime")
    return d.ToISOString()
end function

' "Tell your friends you're watching": a friends-only post.
function OpPost(p as object) as dynamic
    me = MyId()
    titleId = ImportTitle(p.title)
    if titleId = "" or me = "" then return invalid
    r = RestWrite("POST", "posts", { author_id: me, title_id: titleId, watching: p.watching = true, recommend: p.recommend = true, headline: invalid, body: invalid, visibility: "friends" })
    if not r.ok then return invalid
    return { posted: true }
end function

function OpSearch(p as object) as dynamic
    q = AsStr(p.q)
    mood = Fn("mood-search", { q: q })
    hits = Fn("title-search", { q: q })
    titles = []
    seen = {}
    for each x in Arr(IIf(hits.ok and IsAA(hits.data), hits.data.results, []))
        t = FromSearchResult(x)
        if not seen.DoesExist(RefKey(t))
            seen[RefKey(t)] = true
            titles.Push(t)
        end if
    end for
    moodShows = []
    moodMovies = []
    understood = []
    if mood.ok and IsAA(mood.data)
        understood = Arr(mood.data.understood)
        for each x in Arr(mood.data.shows)
            moodShows.Push(FromSearchResult(x))
        end for
        for each x in Arr(mood.data.movies)
            moodMovies.Push(FromSearchResult(x))
        end for
    end if
    if not hits.ok and not mood.ok then return invalid
    return { q: q, titles: titles, shows: moodShows, movies: moodMovies, understood: understood }
end function

function IIf(cond as boolean, a as dynamic, b as dynamic) as dynamic
    if cond then return a
    return b
end function

' Shows sent from the phone with Send to TV, newest first; each opens once.
function OpCasts(p as object) as dynamic
    since = AsStr(p.since)
    r = Rest("tv_casts?select=id,kind,external_id,name,poster_path,created_at&opened_at=is.null&created_at=gt." + Esc(since) + "&order=created_at.desc&limit=1")
    if not r.ok then return invalid
    rows = Arr(r.data)
    if rows.Count() = 0 then return { cast: invalid }
    c = rows[0]
    RestWrite("PATCH", "tv_casts?id=eq." + AsStr(c.id), { opened_at: IsoNow() })
    kind = "show"
    if c.kind = "movie" then kind = "movie"
    return { cast: { kind: kind, externalId: AsStr(c.external_id), name: AsStr(c.name), posterPath: AsStr(c.poster_path), backdropPath: "", overview: "" }, createdAt: AsStr(c.created_at) }
end function

' Opens a streaming app on this Roku through its own External Control Protocol.
function OpLaunch(p as object) as dynamic
    xfer = CreateObject("roUrlTransfer")
    port = CreateObject("roMessagePort")
    xfer.SetMessagePort(port)
    xfer.SetUrl("http://127.0.0.1:8060/launch/" + AsStr(p.channelId))
    xfer.SetRequest("POST")
    if not xfer.AsyncPostFromString("") then return { error: "launch" }
    msg = Wait(10000, port)
    if Type(msg) = "roUrlEvent" and msg.GetResponseCode() >= 200 and msg.GetResponseCode() < 300 then return { launched: true }
    return { error: "launch" }
end function

' Midnight at the end of tomorrow on the TV's clock, as a UTC time: the Live sports row
' lists games on now and the rest of today's and tomorrow's.
function EndOfTomorrow() as string
    now = CreateObject("roDateTime")
    local = CreateObject("roDateTime")
    local.ToLocalTime()
    sinceMidnight = local.GetHours() * 3600 + local.GetMinutes() * 60 + local.GetSeconds()
    until = CreateObject("roDateTime")
    until.FromSeconds(now.AsSeconds() - sinceMidnight + 2 * 86400)
    return until.ToISOString()
end function
