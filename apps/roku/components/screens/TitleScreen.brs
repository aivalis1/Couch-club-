sub init()
    m.buttons = m.top.FindNode("buttons")
    m.buttons.ObserveField("pressedId", "onButton")
    m.status = m.top.FindNode("status")
    m.global.ObserveField("library", "paintButtons")
    m.posted = false
    m.busy = false
end sub

sub focusIn(args = invalid as dynamic)
    m.buttons.callFunc("focusIn")
end sub

sub load()
    t = m.top.item.title
    m.title = t
    m.option = invalid
    m.top.FindNode("name").text = t.name
    layoutText()
    meta = "Show"
    if t.kind = "movie" then meta = "Movie"
    if t.year <> invalid then meta = meta + " · " + AsStr(t.year)
    m.top.FindNode("meta").text = meta
    m.top.FindNode("overview").text = AsStr(t.overview)
    m.top.FindNode("poster").uri = PosterUrl(t.posterPath, "w500")
    if AsStr(t.backdropPath) <> "" then m.top.FindNode("backdrop").uri = BackdropUrl(t.backdropPath)
    m.top.FindNode("watchLabel").text = "Finding where to watch…"
    paintButtons()
    RunTask("titleInfo", { kind: t.kind, externalId: t.externalId, country: Country() }, "onInfo")
end sub

function Country() as string
    p = m.global.profile
    if IsAA(p) and AsStr(p.country) <> "" then return p.country
    return "US"
end function

function MyServices() as object
    p = m.global.profile
    if IsAA(p) then return Arr(p.myServices)
    return []
end function

sub onInfo(e as object)
    r = e.GetData()
    if not r.ok
        m.top.FindNode("watchLabel").text = ""
        return
    end if
    info = r.data
    meta = "Show"
    if m.title.kind = "movie" then meta = "Movie"
    if info.year <> invalid then meta = meta + " · " + AsStr(info.year)
    genres = Arr(info.genres)
    if genres.Count() > 0 then meta = meta + " · " + JoinNames(genres, 3).Replace(" and ", ", ")
    if info.runtimeMinutes <> invalid and info.runtimeMinutes > 0
        h = Int(info.runtimeMinutes / 60)
        mins = info.runtimeMinutes mod 60
        if h > 0 then meta = meta + " · " + h.ToStr() + "h " + mins.ToStr() + "m" else meta = meta + " · " + mins.ToStr() + "m"
    end if
    m.top.FindNode("meta").text = meta
    if AsStr(info.overview) <> "" then m.top.FindNode("overview").text = info.overview
    if AsStr(info.backdropPath) <> "" then m.top.FindNode("backdrop").uri = BackdropUrl(info.backdropPath)
    if AsStr(info.posterPath) <> "" then m.top.FindNode("poster").uri = PosterUrl(info.posterPath, "w500")
    if AsStr(info.name) <> ""
        m.title.name = info.name
        m.top.FindNode("name").text = info.name
        layoutText()
    end if
    if AsStr(m.title.posterPath) = "" then m.title.posterPath = AsStr(info.posterPath)
    ' Keep the details for the library and posts.
    if AsStr(m.title.overview) = "" then m.title.overview = AsStr(info.overview)
    if AsStr(m.title.backdropPath) = "" then m.title.backdropPath = AsStr(info.backdropPath)

    offers = Arr(info.offers)
    m.option = BestWatchOption(offers, MyServices(), Country())
    if m.option = invalid
        m.top.FindNode("watchLabel").text = "Not streaming anywhere we know of yet"
    else
        m.top.FindNode("watchLabel").text = m.option.label
    end if
    others = []
    for each n in ServiceNames(offers)
        if m.option = invalid or m.option.service = invalid or n <> m.option.service.name then others.Push(n)
    end for
    if others.Count() > 0 then m.top.FindNode("alsoOn").text = "Also on " + JoinNames(others, 4)
    paintButtons()
end sub

function Marks() as object
    lib = m.global.library
    k = RefKey(m.title)
    if IsAA(lib) and lib.DoesExist(k) then return lib[k]
    return { saved: false, loved: false, notForMe: false, watching: false }
end function

sub paintButtons()
    if m.title = invalid then return
    mk = Marks()
    list = []
    if m.option <> invalid and m.option.service <> invalid
        list.Push({ id: "watch", text: "Watch on " + m.option.service.name, primary: true })
    end if
    if mk.watching then list.Push({ id: "done", text: "Done watching" })
    if mk.saved then list.Push({ id: "save", text: "Saved", on: true }) else list.Push({ id: "save", text: "Save" })
    if mk.loved then list.Push({ id: "love", text: "Loved it", on: true }) else list.Push({ id: "love", text: "Loved it" })
    if mk.notForMe then list.Push({ id: "nope", text: "Not for me", on: true }) else list.Push({ id: "nope", text: "Not for me" })
    if m.posted then list.Push({ id: "tell", text: "Posted", on: true }) else list.Push({ id: "tell", text: "Tell friends I'm watching" })
    m.buttons.buttons = list
end sub

sub onButton()
    id = m.buttons.pressedId
    if m.busy then return
    mk = Marks()
    if id = "watch"
        s = m.option.service
        if s.roku <> ""
            m.status.text = "Opening " + s.name + ". Look for " + m.title.name + " there."
            RunTask("launch", { channelId: s.roku }, "onLaunch")
        else
            m.status.text = "Open " + s.name + " from your Roku home screen and look for " + m.title.name + "."
        end if
        mark({ status: "watching" })
    else if id = "done"
        mark({ status: "watched" })
        m.status.text = "Off Continue watching."
    else if id = "save"
        mark({ saved: not mk.saved })
        if mk.saved then m.status.text = "Taken off your Watchlist." else m.status.text = "Saved to your Watchlist."
    else if id = "love"
        if mk.loved
            mark({ favorite: false })
            m.status.text = ""
        else
            mark({ favorite: true, status: "watched" })
            m.status.text = "Loved. Couch Club will suggest more like it."
        end if
    else if id = "nope"
        if mk.notForMe
            mark({ status: invalid })
            m.status.text = ""
        else
            mark({ status: "gave_up", favorite: false })
            m.status.text = "Got it. We won't suggest it again."
        end if
    else if id = "tell" and not m.posted
        m.busy = true
        m.status.text = "Posting…"
        RunTask("post", { title: m.title, watching: true }, "onPosted")
    end if
end sub

sub mark(change as object)
    m.busy = true
    RunTask("mark", { title: m.title, mark: change, rowId: AsStr(m.top.item.rowId) }, "onMarked")
end sub

sub onMarked(e as object)
    m.busy = false
    r = e.GetData()
    if r.ok
        m.global.library = r.data.library
    else
        m.status.text = r.error
    end if
end sub

sub onPosted(e as object)
    m.busy = false
    r = e.GetData()
    if r.ok
        m.posted = true
        m.status.text = "Posted. Your friends can see you're watching."
        paintButtons()
    else
        m.status.text = r.error
    end if
end sub

sub onLaunch(e as object)
    r = e.GetData()
    if not r.ok and m.option <> invalid and m.option.service <> invalid
        m.status.text = "Couldn't open " + m.option.service.name + ". Add it from the Roku Channel Store, or open it from your Roku home screen."
    end if
end sub

' The details sit right under the name, one line or two.
sub layoutText()
    h = m.top.FindNode("name").BoundingRect().height
    if h < 60 then h = 60
    m.top.FindNode("meta").translation = [0, h + 16]
    m.top.FindNode("overview").translation = [0, h + 66]
end sub
