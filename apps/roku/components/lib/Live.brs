' The live sports row: which leagues to ask for, and the order games go in.
' Keep in step with apps/mobile/src/lib/liveSports.ts, liveRules.ts and sportsWatch.ts.

function LiveLeagues() as object
    return [
        { id: "epl", name: "Premier League", sport: "Soccer" }
        { id: "laliga", name: "La Liga", sport: "Soccer" }
        { id: "seriea", name: "Serie A", sport: "Soccer" }
        { id: "bundesliga", name: "Bundesliga", sport: "Soccer" }
        { id: "ligue1", name: "Ligue 1", sport: "Soccer" }
        { id: "greece", name: "Greek Super League", sport: "Soccer" }
        { id: "eredivisie", name: "Eredivisie", sport: "Soccer" }
        { id: "portugal", name: "Primeira Liga", sport: "Soccer" }
        { id: "scotland", name: "Scottish Premiership", sport: "Soccer" }
        { id: "championship", name: "EFL Championship", sport: "Soccer" }
        { id: "mls", name: "MLS", sport: "Soccer" }
        { id: "ligamx", name: "Liga MX", sport: "Soccer" }
        { id: "ucl", name: "Champions League", sport: "Soccer" }
        { id: "uel", name: "Europa League", sport: "Soccer" }
        { id: "uecl", name: "Conference League", sport: "Soccer" }
        { id: "facup", name: "FA Cup", sport: "Soccer" }
        { id: "nfl", name: "NFL", sport: "American Football" }
        { id: "cfb", name: "College Football", sport: "American Football" }
        { id: "nba", name: "NBA", sport: "Basketball" }
        { id: "wnba", name: "WNBA", sport: "Basketball" }
        { id: "cbb", name: "Men's College Basketball", sport: "Basketball" }
        { id: "wcbb", name: "Women's College Basketball", sport: "Basketball" }
        { id: "mlb", name: "MLB", sport: "Baseball" }
        { id: "nhl", name: "NHL", sport: "Ice Hockey" }
    ]
end function

' A shelf's rules as live sports rules, or invalid for an ordinary row.
function ParseRules(raw as dynamic) as dynamic
    if not IsAA(raw) then return invalid
    if AsStr(raw.type) <> "live-sports" then return invalid
    teams = []
    for each t in Arr(raw.teams)
        if IsAA(t) and AsStr(t.name) <> "" then teams.Push({ id: AsStr(t.id), name: AsStr(t.name), shortName: AsStr(t.shortName), sport: AsStr(t.sport) })
    end for
    return { type: "live-sports", sports: Arr(raw.sports), leagues: Arr(raw.leagues), teams: teams, onlyPicks: raw.onlyPicks = true }
end function

function LeaguesToFetch(rules as object) as object
    all = []
    for each l in LiveLeagues()
        all.Push(l.id)
    end for
    if not rules.onlyPicks then return all
    sports = {}
    for each s in rules.sports
        sports[s] = true
    end for
    for each t in rules.teams
        if t.sport <> "" then sports[t.sport] = true
    end for
    ids = []
    for each l in LiveLeagues()
        if Includes(rules.leagues, l.id) or sports.DoesExist(l.sport) then ids.Push(l.id)
    end for
    if ids.Count() = 0 then return all
    return ids
end function

' "Olympiakos FC" and "Olympiacos" match.
function LooseName(name as string) as string
    words = LCase(name).Tokenize(" .-'")
    skip = { fc: 1, cf: 1, sc: 1, ac: 1, afc: 1, cfp: 1, bc: 1, fk: 1, sk: 1, pae: 1, the: 1 }
    out = ""
    for each w in words
        if not skip.DoesExist(w) then out = out + w
    end for
    out = Squash(out).Replace("+", "").Replace("k", "c").Replace("ph", "f")
    return out
end function

function SameTeam(a as string, b as string) as boolean
    x = LooseName(a)
    y = LooseName(b)
    if x = "" or y = "" then return false
    if x = y then return true
    short = x
    long = y
    if Len(x) > Len(y)
        short = y
        long = x
    end if
    return Len(short) >= 5 and Left(long, Len(short)) = short
end function

function TierOf(game as object, rules as object) as integer
    for each t in rules.teams
        if SameTeam(t.name, AsStr(game.homeTeamName)) or SameTeam(t.name, AsStr(game.awayTeamName)) then return 0
    end for
    if Includes(rules.leagues, game.leagueId) then return 1
    if Includes(rules.sports, game.sport) then return 2
    return 3
end function

function LeagueServiceIds(leagueName as string) as object
    n = LCase(leagueName)
    table = [
        ["nfl", ["paramount", "peacock", "foxone", "espn", "prime", "netflix", "youtubetv", "nflplus"]]
        ["nba", ["espn", "peacock", "prime", "nbaleaguepass"]]
        ["mlb", ["mlbtv", "espn", "peacock", "foxone", "netflix"]]
        ["nhl", ["espn", "max", "hulu"]]
        ["premier league", ["peacock", "usa"]]
        ["la liga", ["espn"]]
        ["serie a", ["paramount"]]
        ["bundesliga", ["usa", "peacock"]]
        ["ligue 1", ["bein", "fubo", "sling"]]
        ["eredivisie", ["espn"]]
        ["scottish", ["paramount"]]
        ["major league soccer", ["apple"]]
        ["mls", ["apple"]]
        ["champions league", ["paramount"]]
        ["europa league", ["paramount"]]
        ["conference league", ["paramount"]]
        ["fa cup", ["espn"]]
    ]
    for each row in table
        if Instr(1, n, row[0]) > 0 then return row[1]
    end for
    return []
end function

function BroadcastServices(name as string) as object
    n = Squash(name)
    if n = "" then return []
    if Left(n, 4) = "dazn" then return ["dazn"]
    espnTv = ["espn", "espn2", "espnu", "espnews", "espndeportes", "secn", "secnetwork", "accn", "accnetwork", "abc"]
    foxTv = ["fox", "fs1", "fs2", "foxdeportes", "btn", "bigtennetwork"]
    turnerTv = ["tnt", "tbs", "trutv", "tntsports"]
    nbcTv = ["nbc", "usanet", "usanetwork", "usa", "cnbc", "telemundo", "universo"]
    direct = [
        [["peacock", "nbc", "telemundo"], "peacock"]
        [["usanet", "usanetwork", "usa"], "usa"]
        [["espn", "espn2", "espnu", "espnews", "espn+", "espnplus", "espndeportes", "abc", "secn", "secn+", "secnetwork", "accn", "accnx", "accnetwork", "longhornnetwork"], "espn"]
        [["fox", "fs1", "fs2", "foxdeportes", "btn", "bigtennetwork", "foxone"], "foxone"]
        [["cbs", "paramount+", "paramountplus"], "paramount"]
        [["tnt", "tbs", "trutv", "tntsports", "max", "hbomax"], "max"]
        [["primevideo", "primevideolocal", "prime", "amazonprimevideo"], "prime"]
        [["appletv", "appletv+", "mlsseasonpass"], "apple"]
        [["netflix"], "netflix"]
        [["youtube"], "youtube"]
        [["nflnet", "nflnetwork", "nfl+", "nflplus"], "nflplus"]
        [["nbatv", "nbaleaguepass"], "nbaleaguepass"]
        [["mlbtv", "mlb.tv", "mlbnetwork", "mlbn"], "mlbtv"]
        [["beinsports", "bein"], "bein"]
        [["fubo", "fubosports"], "fubo"]
    ]
    out = []
    for each row in direct
        if Includes(row[0], n) and not Includes(out, row[1]) then out.Push(row[1])
    end for
    if Includes(espnTv, n) or Includes(foxTv, n) or Includes(turnerTv, n) or Includes(nbcTv, n) or n = "cbs"
        for each id in ["youtubetv", "fubo"]
            if not Includes(out, id) then out.Push(id)
        end for
    end if
    return out
end function

' Our app ids for where a game is on: from its channels, else where its league usually streams.
function GameApps(game as object) as object
    named = Arr(game.broadcasts)
    if named.Count() = 0 then return LeagueServiceIds(AsStr(game.leagueName))
    ids = []
    for each b in named
        for each id in BroadcastServices(AsStr(b))
            if not Includes(ids, id) then ids.Push(id)
        end for
    end for
    if ids.Count() = 0
        ln = LCase(AsStr(game.leagueName))
        if ln = "nba" then ids = ["nbaleaguepass"]
        if ln = "mlb" then ids = ["mlbtv"]
        if ln = "nhl" then ids = ["espn"]
    end if
    return ids
end function

' Games on now, then starting soon; each: your teams, your leagues (in your order), your sports, the rest.
function RankGames(data as object, rules as object, myServices as object, onlyMyApps as boolean) as object
    seen = {}
    out = []
    for each list in [Arr(data.live), Arr(data.soon)]
        tiers = [[], [], [], []]
        for each g in list
            id = AsStr(g.externalId)
            if not seen.DoesExist(id)
                seen[id] = true
                tier = TierOf(g, rules)
                apps = GameApps(g)
                mine = []
                for each a in apps
                    if Includes(myServices, a) then mine.Push(a)
                end for
                keep = not (rules.onlyPicks and tier = 3)
                if keep and onlyMyApps then keep = mine.Count() > 0 or tier = 0 or (apps.Count() = 0 and tier <> 3)
                if keep then tiers[tier].Push({ game: g, tier: tier, apps: apps, myApps: mine })
            end if
        end for
        ' Leagues go in the order they were picked.
        byLeague = []
        for each lid in rules.leagues
            for each r in tiers[1]
                if r.game.leagueId = lid then byLeague.Push(r)
            end for
        end for
        tiers[1] = byLeague
        for each t in tiers
            out.Append(t)
        end for
    end for
    return out
end function

' "Watch on Peacock", "On ESPN or Fox One", or the channel.
function GameFooter(r as object) as string
    ids = r.myApps
    if ids.Count() = 0 then ids = r.apps
    names = []
    for each id in ids
        s = ServiceById(id)
        if s <> invalid and names.Count() < 2 then names.Push(s.name)
    end for
    where = ""
    if names.Count() = 2
        where = names[0] + " or " + names[1]
    else if names.Count() = 1
        where = names[0]
    end if
    if where = "" and Arr(r.game.broadcasts).Count() > 0 then where = AsStr(r.game.broadcasts[0])
    if where = ""
        if r.game.status = "live" then return "Where to watch"
        return ""
    end if
    if r.game.status = "live" and r.myApps.Count() > 0 then return "Watch on " + where
    return "On " + where
end function

function RulesWhy(rules as object) as string
    names = []
    for each t in rules.teams
        if t.shortName <> "" then names.Push(t.shortName) else names.Push(t.name)
    end for
    for each id in rules.leagues
        for each l in LiveLeagues()
            if l.id = id then names.Push(l.name)
        end for
    end for
    labels = { "Soccer": "Soccer", "American Football": "Football", "Basketball": "Basketball", "Baseball": "Baseball", "Ice Hockey": "Hockey" }
    for each s in rules.sports
        if labels.DoesExist(s) then names.Push(labels[s]) else names.Push(s)
    end for
    if names.Count() = 0 then return "Every game on right now"
    return JoinNames(names, 3) + " first"
end function
