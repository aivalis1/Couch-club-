' Talking to Supabase from a Task thread: REST (PostgREST), Edge Functions and Auth.
' The session lives in m.global.session and the registry, so the TV stays signed in.

function HttpRequest(method as string, url as string, body as dynamic, headers = {} as object, useAuth = true as boolean) as object
    cfg = Config()
    xfer = CreateObject("roUrlTransfer")
    port = CreateObject("roMessagePort")
    xfer.SetMessagePort(port)
    xfer.SetUrl(url)
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.InitClientCertificates()
    xfer.EnableEncodings(true)
    xfer.RetainBodyOnError(true)
    xfer.AddHeader("apikey", cfg.anonKey)
    xfer.AddHeader("Content-Type", "application/json")
    xfer.AddHeader("X-Client-Info", "couch-club-roku/1.0")
    if useAuth
        token = AccessToken()
        if token <> "" then xfer.AddHeader("Authorization", "Bearer " + token)
    end if
    for each k in headers
        xfer.AddHeader(k, headers[k])
    end for
    started = false
    if method = "GET"
        started = xfer.AsyncGetToString()
    else
        xfer.SetRequest(method)
        payload = ""
        if body <> invalid then payload = FormatJson(body)
        started = xfer.AsyncPostFromString(payload)
    end if
    if not started then return { code: 0, data: invalid, ok: false }
    msg = Wait(30000, port)
    if Type(msg) <> "roUrlEvent"
        xfer.AsyncCancel()
        return { code: 0, data: invalid, ok: false }
    end if
    code = msg.GetResponseCode()
    text = msg.GetString()
    data = invalid
    if text <> "" then data = ParseJson(text)
    return { code: code, data: data, ok: code >= 200 and code < 300 }
end function

' ---------- Session ----------

function AccessToken() as string
    s = m.global.session
    if not IsAA(s) or AsStr(s.accessToken) = "" then return ""
    ' Refresh a minute before it runs out.
    if s.expiresAt <> invalid and s.expiresAt - NowSeconds() < 60
        if not RefreshSession() then return ""
        s = m.global.session
    end if
    return AsStr(s.accessToken)
end function

' Turns Supabase's auth answer into our session and keeps it.
function SaveSession(data as dynamic) as boolean
    if not IsAA(data) or AsStr(data.access_token) = "" then return false
    userId = ""
    if IsAA(data.user) then userId = AsStr(data.user.id)
    expiresIn = 3600
    if data.expires_in <> invalid then expiresIn = data.expires_in
    session = { accessToken: data.access_token, refreshToken: AsStr(data.refresh_token), expiresAt: NowSeconds() + expiresIn, userId: userId }
    reg = CreateObject("roRegistrySection", "auth")
    reg.Write("refreshToken", session.refreshToken)
    reg.Write("userId", userId)
    reg.Flush()
    m.global.session = session
    return true
end function

function RefreshSession() as boolean
    refresh = ""
    s = m.global.session
    if IsAA(s) then refresh = AsStr(s.refreshToken)
    if refresh = ""
        reg = CreateObject("roRegistrySection", "auth")
        if reg.Exists("refreshToken") then refresh = reg.Read("refreshToken")
    end if
    if refresh = "" then return false
    r = HttpRequest("POST", Config().supabaseUrl + "/auth/v1/token?grant_type=refresh_token", { refresh_token: refresh }, {}, false)
    if r.ok then return SaveSession(r.data)
    ' Only a clear no from the server signs the TV out; a network blip keeps the session.
    if r.code = 400 or r.code = 401 then ClearSession()
    return false
end function

sub ClearSession()
    reg = CreateObject("roRegistrySection", "auth")
    reg.Delete("refreshToken")
    reg.Delete("userId")
    reg.Flush()
    m.global.session = { accessToken: "", refreshToken: "", expiresAt: 0, userId: "" }
end sub

function MyId() as string
    s = m.global.session
    if IsAA(s) then return AsStr(s.userId)
    return ""
end function

' ---------- REST, RPC and functions ----------

function Rest(path as string) as object
    return HttpRequest("GET", Config().supabaseUrl + "/rest/v1/" + path, invalid)
end function

function RestWrite(method as string, path as string, body as dynamic, prefer = "return=minimal" as string) as object
    return HttpRequest(method, Config().supabaseUrl + "/rest/v1/" + path, body, { "Prefer": prefer })
end function

function Rpc(name as string, args as object) as object
    return HttpRequest("POST", Config().supabaseUrl + "/rest/v1/rpc/" + name, args)
end function

function Fn(name as string, body as object, useAuth = true as boolean) as object
    return HttpRequest("POST", Config().supabaseUrl + "/functions/v1/" + name, body, {}, useAuth)
end function

function Esc(s as string) as string
    x = CreateObject("roUrlTransfer")
    return x.Escape(s)
end function

' PostgREST's in.(...) list, quoted.
function InList(ids as object) as string
    out = ""
    for each id in ids
        if out <> "" then out = out + ","
        out = out + Chr(34) + id + Chr(34)
    end for
    return "in.(" + out + ")"
end function
