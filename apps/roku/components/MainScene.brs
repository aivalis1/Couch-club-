' The app's frame: sign-in, the top menu and its pages, and screens opened on top (titles and games).

sub init()
    m.top.backgroundColor = "0x121212FF"
    m.top.backgroundUri = ""
    m.global.AddFields({ session: {}, profile: {}, library: {}, follows: [] })
    m.pages = m.top.FindNode("pages")
    m.topBar = m.top.FindNode("top")
    m.nav = m.top.FindNode("nav")
    m.stack = m.top.FindNode("stack")
    m.loading = m.top.FindNode("loading")
    m.nav.ObserveField("selected", "onTab")
    m.nav.ObserveField("enter", "enterPage")
    m.castTimer = m.top.FindNode("castTimer")
    m.castTimer.ObserveField("fire", "checkCasts")
    m.signedIn = false
    m.pending = invalid
    m.global.ObserveField("session", "onSession")

    reg = CreateObject("roRegistrySection", "auth")
    if reg.Exists("refreshToken")
        RunTask("restore", {}, "onRestore")
    else
        showSignIn()
    end if
end sub

sub onRestore(e as object)
    r = e.GetData()
    if r.ok and r.data.signedIn then showMain() else showSignIn()
end sub

' Signed out somewhere else, or the session ran out for good.
sub onSession()
    s = m.global.session
    if m.signedIn and (not IsAA(s) or AsStr(s.accessToken) = "") then showSignIn()
end sub

sub showSignIn()
    m.signedIn = false
    m.loading.visible = false
    m.castTimer.control = "stop"
    m.pages.visible = false
    m.topBar.visible = false
    m.pages.RemoveChildrenIndex(m.pages.GetChildCount(), 0)
    m.stack.RemoveChildrenIndex(m.stack.GetChildCount(), 0)
    m.signIn = m.stack.CreateChild("SignInScreen")
    m.signIn.ObserveField("signedIn", "onSignedIn")
    m.signIn.callFunc("start")
    m.signIn.callFunc("focusIn")
end sub

sub onSignedIn()
    m.stack.RemoveChildrenIndex(m.stack.GetChildCount(), 0)
    m.signIn = invalid
    showMain()
end sub

sub showMain()
    m.signedIn = true
    m.loading.visible = false
    m.pages.RemoveChildrenIndex(m.pages.GetChildCount(), 0)
    m.screens = {}
    for each kind in [["home", "HomeScreen"], ["friends", "FriendsScreen"], ["search", "SearchScreen"], ["saved", "SavedScreen"], ["profile", "ProfileScreen"]]
        s = m.pages.CreateChild(kind[1])
        s.visible = false
        m.screens[kind[0]] = s
    end for
    m.screens.profile.ObserveField("signOut", "onSignOut")
    m.pages.visible = true
    m.topBar.visible = true
    m.current = ""
    showPage("home")
    m.screens.home.callFunc("focusIn")
    m.screens.home.callFunc("reload")
    m.screens.saved.callFunc("reload")
    m.since = CreateObject("roDateTime").ToISOString()
    m.castTimer.control = "start"
    if m.pending <> invalid
        openTitleFromLink(m.pending)
        m.pending = invalid
    end if
end sub

sub showPage(id as string)
    if m.current = id then return
    for each k in m.screens
        m.screens[k].visible = (k = id)
    end for
    m.current = id
    page = m.screens[id]
    if id = "friends" or id = "profile" then page.callFunc("reload")
end sub

sub onTab()
    showPage(m.nav.selected)
    m.nav.callFunc("focusIn")
end sub

sub enterPage()
    m.screens[m.current].callFunc("focusIn")
end sub

' ---------- Screens on top ----------

sub onOpen()
    req = m.top.openRequest
    if req = invalid then return
    if req.type = "game"
        s = CreateObject("roSGNode", "GameScreen")
        s.game = req.game
    else
        s = CreateObject("roSGNode", "TitleScreen")
        s.item = req
    end if
    pushScreen(s)
end sub

sub pushScreen(s as object)
    ' Only one title or game at a time on top of the menu pages: opening another replaces it.
    m.stack.RemoveChildrenIndex(m.stack.GetChildCount(), 0)
    m.stack.AppendChild(s)
    m.pages.visible = false
    m.topBar.visible = false
    s.callFunc("focusIn")
end sub

sub popScreen()
    if m.stack.GetChildCount() = 0 or not m.signedIn then return
    m.stack.RemoveChildrenIndex(m.stack.GetChildCount(), 0)
    m.pages.visible = true
    m.topBar.visible = true
    m.screens[m.current].callFunc("focusIn")
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press or not m.signedIn then return false
    if m.stack.GetChildCount() > 0
        if key = "back"
            popScreen()
            return true
        end if
        return false
    end if
    if not m.nav.IsInFocusChain() and (key = "up" or key = "back")
        m.nav.callFunc("focusIn")
        return true
    end if
    ' Back on Home's menu leaves the app.
    return false
end function

sub onSignOut()
    RunTask("signOut", {}, "onSignedOut")
end sub

sub onSignedOut()
    m.global.library = {}
    m.global.profile = {}
    showSignIn()
end sub

' ---------- Send to TV from the phone ----------

sub checkCasts()
    if not m.signedIn or m.castBusy = true then return
    m.castBusy = true
    RunTask("casts", { since: m.since }, "onCasts")
end sub

sub onCasts(e as object)
    m.castBusy = false
    r = e.GetData()
    if not r.ok or r.data.cast = invalid then return
    m.since = r.data.createdAt
    m.top.openRequest = { type: "title", title: r.data.cast }
end sub

' ---------- Deep links: contentId "movie:603" or "show:1399" ----------

sub onDeepLink(e as object)
    args = e.GetData()
    if not IsAA(args) or AsStr(args.contentId) = "" then return
    parts = AsStr(args.contentId).Split(":")
    if parts.Count() <> 2 then return
    kind = parts[0]
    if kind <> "movie" then kind = "show"
    t = { kind: kind, externalId: parts[1], name: "", posterPath: "", backdropPath: "", overview: "" }
    if m.signedIn then openTitleFromLink(t) else m.pending = t
end sub

sub openTitleFromLink(t as object)
    m.top.openRequest = { type: "title", title: t }
end sub
