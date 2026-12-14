' Helpers shared by the screens and the data task.

function Config() as object
    return {
        supabaseUrl: "https://slegoyrcqcrnvrvtpdhd.supabase.co"
        ' The public (publishable) key, as the website ships it. Provider keys stay on the server.
        anonKey: "sb_publishable_4tjjoY97Gcu8XGw89xrAKw_Unmd2R5H"
        website: "https://couchclubtv.com"
    }
end function

function Colors() as object
    return {
        background: "0x121212FF"
        surface: "0x1E1C1BFF"
        raised: "0x2A2725FF"
        border: "0x33302DFF"
        text: "0xF4F1ECFF"
        muted: "0xA9A39CFF"
        accent: "0xFF6B5EFF"
        onAccent: "0x14161CFF"
        teal: "0x3FD6B2FF"
        live: "0xFF4F4FFF"
    }
end function

function AsStr(v as dynamic) as string
    if v = invalid then return ""
    t = Type(v)
    if t = "roString" or t = "String" then return v
    if t = "roInt" or t = "roInteger" or t = "Integer" or t = "LongInteger" or t = "roLongInteger" then return v.ToStr()
    if t = "roFloat" or t = "Float" or t = "Double" or t = "roDouble"
        if v = Int(v) then return Int(v).ToStr()
        return v.ToStr()
    end if
    if t = "roBoolean" or t = "Boolean"
        if v then return "true"
        return "false"
    end if
    return ""
end function

function IsArr(v as dynamic) as boolean
    return v <> invalid and GetInterface(v, "ifArray") <> invalid
end function

function IsAA(v as dynamic) as boolean
    return v <> invalid and GetInterface(v, "ifAssociativeArray") <> invalid
end function

function Arr(v as dynamic) as object
    if IsArr(v) then return v
    return []
end function

function RefKey(t as object) as string
    return AsStr(t.kind) + ":" + AsStr(t.externalId)
end function

function PosterUrl(path as dynamic, imgSize = "w342" as string) as string
    p = AsStr(path)
    if p = "" then return ""
    if Left(p, 1) <> "/" then p = "/" + p
    return "https://image.tmdb.org/t/p/" + imgSize + p
end function

function BackdropUrl(path as dynamic) as string
    return PosterUrl(path, "w1280")
end function

' A title from a function's search-result shape.
function FromSearchResult(r as object) as object
    return {
        kind: AsStr(r.kind), externalId: AsStr(r.externalId), name: AsStr(r.name), year: r.year,
        posterPath: AsStr(r.posterPath), backdropPath: AsStr(r.backdropPath), overview: AsStr(r.overview)
    }
end function

' A title from a catalog row (titles table), or invalid when it has no TMDB id.
function FromTitleRow(row as dynamic) as dynamic
    if not IsAA(row) then return invalid
    ext = ""
    for each e in Arr(row.external_ids)
        if e.provider = "tmdb" then ext = AsStr(e.external_id)
    end for
    kind = AsStr(row.kind)
    if ext = "" or (kind <> "movie" and kind <> "show") then return invalid
    return { kind: kind, externalId: ext, name: AsStr(row.name), year: row.year, posterPath: AsStr(row.poster_path), backdropPath: AsStr(row.backdrop_path), overview: "" }
end function

' ---------- Streaming services ----------

' Our services, the names TMDB gives them, and their Roku channel ids, so Watch can open the app.
function Services() as object
    return [
        { id: "netflix", name: "Netflix", matches: ["netflix"], roku: "12" }
        { id: "prime", name: "Prime Video", matches: ["amazonprimevideo", "primevideo", "amazonvideo"], roku: "13" }
        { id: "disney", name: "Disney+", matches: ["disneyplus", "disney+"], roku: "291097" }
        { id: "max", name: "Max", matches: ["max", "hbomax"], roku: "61322" }
        { id: "hulu", name: "Hulu", matches: ["hulu"], roku: "2285" }
        { id: "apple", name: "Apple TV", matches: ["appletvplus", "appletv+", "appletv"], roku: "551012" }
        { id: "peacock", name: "Peacock", matches: ["peacock"], roku: "593099" }
        { id: "paramount", name: "Paramount+", matches: ["paramountplus", "paramount+"], roku: "31440" }
        { id: "youtube", name: "YouTube", matches: ["youtube"], roku: "837" }
        { id: "espn", name: "ESPN", matches: ["espnplus", "espn+", "espn"], roku: "34376" }
        { id: "starz", name: "Starz", matches: ["starz"], roku: "65067" }
        { id: "mgm", name: "MGM+", matches: ["mgmplus", "mgm+"], roku: "" }
        { id: "amc", name: "AMC+", matches: ["amcplus", "amc+"], roku: "" }
        { id: "britbox", name: "BritBox", matches: ["britbox"], roku: "" }
        { id: "crunchyroll", name: "Crunchyroll", matches: ["crunchyroll"], roku: "2595" }
        { id: "tubi", name: "Tubi", matches: ["tubi"], roku: "41468" }
        { id: "pluto", name: "Pluto TV", matches: ["plutotv"], roku: "74519" }
        { id: "fubo", name: "Fubo", matches: ["fubotv", "fubo"], roku: "43465" }
        { id: "sling", name: "Sling TV", matches: ["slingtv"], roku: "46041" }
        { id: "dazn", name: "DAZN", matches: ["dazn"], roku: "" }
        { id: "foxone", name: "Fox One", matches: ["foxone"], roku: "" }
        { id: "youtubetv", name: "YouTube TV", matches: ["youtubetv"], roku: "195316" }
        { id: "nflplus", name: "NFL+", matches: ["nfl+", "nflplus"], roku: "" }
        { id: "nbaleaguepass", name: "NBA League Pass", matches: ["nbaleaguepass"], roku: "" }
        { id: "mlbtv", name: "MLB.TV", matches: ["mlbtv", "mlb.tv"], roku: "" }
        { id: "bein", name: "beIN Sports", matches: ["beinsports", "bein"], roku: "" }
        { id: "usa", name: "USA Network", matches: ["usanetwork"], roku: "" }
    ]
end function

function ServiceById(id as string) as dynamic
    for each s in Services()
        if s.id = id then return s
    end for
    return invalid
end function

' Lower case, letters, digits and + only: "Disney Plus" -> "disneyplus".
function Squash(s as string) as string
    out = ""
    low = LCase(s)
    for i = 1 to Len(low)
        c = Mid(low, i, 1)
        if (c >= "a" and c <= "z") or (c >= "0" and c <= "9") or c = "+" then out = out + c
    end for
    return out
end function

' Which of our services a provider name is. "Max Amazon Channel" counts as Max.
function ServiceFor(providerName as string) as dynamic
    name = Squash(providerName)
    for each s in Services()
        for each m in s.matches
            if name = m or Left(name, Len(m)) = m then return s
        end for
    end for
    return invalid
end function

function Includes(list as dynamic, v as dynamic) as boolean
    for each x in Arr(list)
        if x = v then return true
    end for
    return false
end function

' The best way to watch, for the big button: your service first, then free, then any subscription.
function BestWatchOption(offers as object, mine as object, homeCountry as string) as dynamic
    streams = []
    home = []
    for each o in offers
        isStream = (o.offer = "subscription" or o.offer = "free" or o.offer = "ads")
        isHome = (AsStr(o.country) = "" or UCase(AsStr(o.country)) = UCase(homeCountry))
        if isStream
            s = ServiceFor(AsStr(o.service))
            if s <> invalid and Includes(mine, s.id) then return { label: "Watch on " + s.name, mine: true, service: s, provider: o.service }
            if isHome then streams.Push(o)
        end if
        if isHome then home.Push(o)
    end for
    for each o in streams
        if o.offer <> "subscription" then return OptionFor("Free on ", o)
    end for
    if streams.Count() > 0 then return OptionFor("On ", streams[0])
    for each o in home
        if o.offer = "rent" or o.offer = "buy" then return { label: "Rent or buy", mine: false, service: invalid, provider: "" }
    end for
    for each o in offers
        if o.offer = "subscription" or o.offer = "free" or o.offer = "ads"
            opt = OptionFor("On ", o)
            opt.label = opt.label + " abroad"
            return opt
        end if
    end for
    return invalid
end function

function OptionFor(prefix as string, o as object) as object
    s = ServiceFor(AsStr(o.service))
    name = AsStr(o.service)
    if s <> invalid then name = s.name
    return { label: prefix + name, mine: false, service: s, provider: AsStr(o.service) }
end function

' Service names for "Also on", without repeats.
function ServiceNames(offers as object) as object
    seen = {}
    out = []
    for each o in offers
        if o.offer <> "rent" and o.offer <> "buy"
            s = ServiceFor(AsStr(o.service))
            name = AsStr(o.service)
            if s <> invalid then name = s.name
            if not seen.DoesExist(name)
                seen[name] = true
                out.Push(name)
            end if
        end if
    end for
    return out
end function

' ---------- Time ----------

' Supabase and ESPN times ("2026-12-14T19:22:26.123+00:00", "2026-12-14T19:22Z") as seconds since 1970, UTC.
function IsoSeconds(iso as dynamic) as integer
    s = AsStr(iso)
    if Len(s) < 16 then return 0
    base = Left(s, 16)
    secs = "00"
    if Len(s) >= 19 and Mid(s, 17, 1) = ":" then secs = Mid(s, 18, 2)
    d = CreateObject("roDateTime")
    d.FromISO8601String(base + ":" + secs + "Z")
    return d.AsSeconds()
end function

function NowSeconds() as integer
    d = CreateObject("roDateTime")
    return d.AsSeconds()
end function

' "now", "5m", "3h", "2d", or a date.
function TimeAgo(iso as dynamic) as string
    s = NowSeconds() - IsoSeconds(iso)
    if s < 0 then s = 0
    if s < 60 then return "now"
    if s < 3600 then return Int(s / 60).ToStr() + "m"
    if s < 86400 then return Int(s / 3600).ToStr() + "h"
    if s < 7 * 86400 then return Int(s / 86400).ToStr() + "d"
    d = CreateObject("roDateTime")
    d.FromSeconds(IsoSeconds(iso))
    d.ToLocalTime()
    return d.GetMonth().ToStr() + "/" + d.GetDayOfMonth().ToStr()
end function

' "7:30 PM", "Tomorrow 1:00 PM" or "Sat 12/20 · 3:00 PM", in the TV's time zone.
function KickoffLabel(iso as dynamic) as string
    d = CreateObject("roDateTime")
    d.FromSeconds(IsoSeconds(iso))
    d.ToLocalTime()
    h = d.GetHours()
    ampm = "AM"
    if h >= 12 then ampm = "PM"
    h12 = h mod 12
    if h12 = 0 then h12 = 12
    mins = d.GetMinutes().ToStr()
    if Len(mins) < 2 then mins = "0" + mins
    time = h12.ToStr() + ":" + mins + " " + ampm
    today = CreateObject("roDateTime")
    today.ToLocalTime()
    dayDiff = Int((d.AsSeconds() - (today.AsSeconds() - today.GetHours() * 3600 - today.GetMinutes() * 60 - today.GetSeconds())) / 86400)
    if dayDiff = 0 then return time
    if dayDiff = 1 then return "Tomorrow " + time
    return Left(d.GetWeekday(), 3) + " " + d.GetMonth().ToStr() + "/" + d.GetDayOfMonth().ToStr() + " · " + time
end function

function JoinNames(names as object, maxShown = 2 as integer) as string
    if names.Count() = 0 then return ""
    shown = []
    for i = 0 to names.Count() - 1
        if i < maxShown then shown.Push(names[i])
    end for
    more = names.Count() - shown.Count()
    if more > 0
        out = ""
        for i = 0 to shown.Count() - 1
            if i > 0 then out = out + ", "
            out = out + shown[i]
        end for
        return out + " and " + more.ToStr() + " more"
    end if
    if shown.Count() = 1 then return shown[0]
    out = ""
    for i = 0 to shown.Count() - 2
        if i > 0 then out = out + ", "
        out = out + shown[i]
    end for
    return out + " and " + shown[shown.Count() - 1]
end function
