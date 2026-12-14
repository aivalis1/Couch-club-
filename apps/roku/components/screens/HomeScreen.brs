sub init()
    m.rows = m.top.FindNode("rows")
    m.backdrop = m.top.FindNode("backdrop")
    m.spinner = m.top.FindNode("spinner")
    m.empty = m.top.FindNode("empty")
    SetupRowList(m.rows, 1800, 520)
    m.rows.ObserveField("rowItemFocused", "onFocusItem")
    m.rows.ObserveField("rowItemSelected", "onSelect")
    m.liveTimer = m.top.FindNode("liveTimer")
    m.liveTimer.ObserveField("fire", "refreshLive")
    m.global.ObserveField("library", "onLibrary")
    m.slots = {}
    m.order = []
    m.version = 0
    m.liveRows = []
    m.loaded = false
end sub

sub focusIn(args = invalid as dynamic)
    if m.rows.content <> invalid and m.rows.content.GetChildCount() > 0
        m.rows.SetFocus(true)
    else
        m.top.SetFocus(true)
    end if
end sub

sub reload(args = invalid as dynamic)
    m.spinner.visible = not m.loaded
    RunTask("home", {}, "onHome")
end sub

sub onHome(e as object)
    r = e.GetData()
    m.spinner.visible = false
    if not r.ok
        if not m.loaded
            m.empty.visible = true
            m.empty.GetChild(0).text = "Couldn't load your rows"
            m.empty.GetChild(1).text = r.error + " Press OK on Home in the menu to try again."
        end if
        return
    end if
    m.loaded = true
    d = r.data
    m.global.profile = d.profile
    m.global.follows = d.follows
    m.global.library = d.library
    m.rowsData = d.rows

    m.order = []
    ' Live sports first: what's on now can't wait. Everyone gets one until they make their own.
    m.liveRows = []
    for each row in d.rows
        if row.live <> invalid then m.liveRows.Push(row)
    end for
    if m.liveRows.Count() = 0
        m.liveRows.Push({ id: "standard-live", name: "Live sports", live: { type: "live-sports", sports: [], leagues: [], teams: d.follows, onlyPicks: false } })
    end if
    for each row in m.liveRows
        m.order.Push("live:" + row.id)
    end for
    m.order.Append(["continue", "watchlist", "friends", "trendingMovies", "trendingShows"])
    for each row in d.rows
        if row.live = invalid then m.order.Push("row:" + row.id)
    end for

    queueSlots()
    refreshLive()
    RunTask("feed", {}, "onFeed")
    RunTask("trending", { services: d.profile.myServices, country: d.profile.country }, "onTrending")
    notForMe = []
    for each k in d.library
        e2 = d.library[k]
        if e2.notForMe then notForMe.Push({ kind: e2.title.kind, externalId: e2.title.externalId })
    end for
    m.rowsById = {}
    for each row in d.rows
        if row.live = invalid
            m.rowsById[row.id] = row
            if row.seeds.Count() > 0
                RunTask("rowPicks", { seeds: row.seeds, exclude: notForMe }, "onRowPicks", row.id)
            end if
        end if
    end for
    render()
    m.liveTimer.control = "start"
end sub

sub render()
    RenderSlots(m.rows, m.order, m.slots)
    hasRows = m.rows.content <> invalid and m.rows.content.GetChildCount() > 0
    m.empty.visible = not hasRows and m.rowsData <> invalid and m.rowsData.Count() = 0
    if hasRows and m.top.IsInFocusChain() and not m.rows.HasFocus() then m.rows.SetFocus(true)
    if hasRows then onFocusItem()
end sub

function NextVersion() as integer
    m.version = m.version + 1
    return m.version
end function

sub setSlot(key as string, slot as object)
    slot.key = key
    slot.version = NextVersion()
    m.slots[key] = slot
end sub

' Continue watching and Watchlist, from the person's library.
sub queueSlots()
    lib = m.global.library
    entries = []
    for each k in lib
        entries.Push(lib[k])
    end for
    entries.SortBy("order")
    watching = []
    watchNext = []
    for each e in entries
        if e.watching then watching.Push(e.title)
        if e.saved and not e.watching and not e.watched and not e.notForMe then watchNext.Push(e.title)
    end for
    setSlot("continue", { name: "Continue watching", why: "What you started with Watch", cardType: "poster", titles: watching })
    setSlot("watchlist", { name: "Watchlist", why: "What you saved, ready when you are", cardType: "poster", titles: watchNext })
end sub

sub onLibrary()
    if not m.loaded then return
    queueSlots()
    render()
end sub

sub refreshLive()
    profile = m.global.profile
    serviceIds = []
    if IsAA(profile) then serviceIds = Arr(profile.myServices)
    for each row in m.liveRows
        RunTask("live", { rules: row.live, myServices: serviceIds }, "onLive", row.id)
    end for
end sub

sub onLive(e as object)
    r = e.GetData()
    if not r.ok then return
    for each row in m.liveRows
        if row.id = r.id
            why = "Nothing on right now · " + RulesWhy(row.live)
            if r.data.liveCount > 0 then why = r.data.liveCount.ToStr() + " on now · " + RulesWhy(row.live)
            setSlot("live:" + row.id, { name: row.name, why: why, cardType: "game", games: r.data.games })
        end if
    end for
    render()
end sub

sub onFeed(e as object)
    r = e.GetData()
    if not r.ok then return
    setSlot("friends", { name: "Popular with friends", why: "What your friends are watching and recommending", cardType: "poster", titles: r.data.popular })
    render()
end sub

sub onTrending(e as object)
    r = e.GetData()
    if not r.ok then return
    setSlot("trendingMovies", { name: "Trending movies", why: "Popular this week", cardType: "poster", titles: r.data.movies })
    setSlot("trendingShows", { name: "Trending shows", why: "Popular this week", cardType: "poster", titles: r.data.shows })
    render()
end sub

sub onRowPicks(e as object)
    r = e.GetData()
    row = m.rowsById[r.id]
    if row = invalid then return
    titles = row.seeds
    if r.ok and r.data.titles.Count() > 0 then titles = r.data.titles
    names = []
    for each s in row.seeds
        names.Push(s.name)
    end for
    setSlot("row:" + row.id, { name: row.name, why: "Because you loved " + JoinNames(names, 2), cardType: "poster", titles: titles, rowId: row.id })
    render()
end sub

' The top pick follows the focus: its picture, name and what it's about.
sub onFocusItem()
    item = FocusedItem(m.rows)
    if item = invalid then return
    m.heroShown = true
    row = item.GetParent()
    slot = m.slots[row.id]
    badge = ""
    if slot <> invalid and slot.why <> invalid then badge = UCase(row.title) + "  ·  " + slot.why
    m.top.FindNode("badge").text = badge
    if item.cardType = "game"
        g = item.payload
        m.top.FindNode("heroTitle").text = g.homeTeamName + " v " + g.awayTeamName
        meta = g.leagueName
        if g.status = "live"
            meta = "Live now · " + meta
        else if g.status = "scheduled"
            meta = KickoffLabel(g.startsAt) + " · " + meta
        end if
        m.top.FindNode("heroMeta").text = meta
        m.top.FindNode("heroText").text = g.footer
        m.backdrop.uri = ""
    else
        t = item.payload.title
        m.top.FindNode("heroTitle").text = t.name
        meta = "Show"
        if t.kind = "movie" then meta = "Movie"
        if t.year <> invalid then meta = meta + " · " + AsStr(t.year)
        m.top.FindNode("heroMeta").text = meta
        m.top.FindNode("heroText").text = AsStr(t.overview)
        if AsStr(t.backdropPath) <> ""
            m.backdrop.uri = BackdropUrl(t.backdropPath)
        else
            m.backdrop.uri = ""
        end if
    end if
end sub

sub onSelect()
    item = SelectedItem(m.rows)
    if item = invalid then return
    if item.cardType = "game"
        OpenItem({ type: "game", game: item.payload })
    else
        OpenItem(item.payload)
    end if
end sub
