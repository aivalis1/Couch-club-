sub init()
    m.code = m.top.FindNode("code")
    m.status = m.top.FindNode("status")
    m.qr = m.top.FindNode("qr")
    m.buttons = m.top.FindNode("buttons")
    m.buttons.buttons = [{ id: "email", text: "Sign in with email instead" }, { id: "new", text: "Get a new code" }]
    m.buttons.ObserveField("pressedId", "onButton")
    m.pollTimer = m.top.FindNode("pollTimer")
    m.pollTimer.ObserveField("fire", "poll")
    m.codeTimer = m.top.FindNode("codeTimer")
    m.codeTimer.ObserveField("fire", "newCode")
    m.link = invalid
    m.polling = false
end sub

sub focusIn(args = invalid as dynamic)
    m.buttons.callFunc("focusIn")
end sub

sub start(args = invalid as dynamic)
    newCode()
    m.codeTimer.control = "start"
end sub

sub stopAll()
    m.pollTimer.control = "stop"
    m.codeTimer.control = "stop"
end sub

sub newCode()
    m.link = invalid
    m.code.text = "…"
    RunTask("tvStart", {}, "onCode")
end sub

sub onCode(e as object)
    r = e.GetData()
    if not r.ok
        m.status.text = r.error + " Choose Get a new code to try again."
        return
    end if
    m.link = r.data
    c = r.data.code
    m.code.text = Left(c, 4) + " " + Mid(c, 5)
    m.status.text = "This screen signs in by itself once you've entered the code."
    drawQr(Config().website + "/link-tv?code=" + c)
    m.pollTimer.control = "start"
end sub

' The QR code as white and black squares, each run of dark modules one rectangle.
sub drawQr(url as string)
    m.qr.RemoveChildrenIndex(m.qr.GetChildCount(), 0)
    rows = QrMatrix(url)
    if rows = invalid then return
    n = rows.Count()
    cell = Int(420 / n)
    offset = Int((480 - cell * n) / 2)
    for y = 0 to n - 1
        x = 0
        while x < n
            if rows[y][x]
                first = x
                while x < n and rows[y][x]
                    x = x + 1
                end while
                r = m.qr.CreateChild("Rectangle")
                r.color = "0x000000FF"
                r.translation = [offset + first * cell, offset + y * cell]
                r.width = (x - first) * cell
                r.height = cell
            else
                x = x + 1
            end if
        end while
    end for
end sub

sub poll()
    if m.link = invalid or m.polling then return
    m.polling = true
    RunTask("tvPoll", { code: m.link.code, secret: m.link.secret }, "onPoll")
end sub

sub onPoll(e as object)
    m.polling = false
    r = e.GetData()
    if not r.ok
        if r.error <> "" and Instr(1, r.error, "Couldn't reach") = 0 then m.status.text = r.error
        return
    end if
    if r.data.status = "signedIn"
        stopAll()
        m.top.signedIn = true
    else if r.data.status = "expired"
        newCode()
    end if
end sub

sub onButton()
    id = m.buttons.pressedId
    if id = "new"
        newCode()
    else if id = "email"
        askEmail()
    end if
end sub

' ---------- Email sign-in ----------

function KeyboardDialog(title as string, message as string, hint as string, button as string) as object
    d = CreateObject("roSGNode", "StandardKeyboardDialog")
    d.title = title
    d.message = [message]
    d.buttons = [button, "Cancel"]
    d.textEditBox.hintText = hint
    return d
end function

sub askEmail()
    d = KeyboardDialog("Sign in with email", "We'll email you a code to type in next.", "you@example.com", "Send code")
    d.ObserveField("buttonSelected", "onEmailDialog")
    d.ObserveField("wasClosed", "onDialogClosed")
    m.top.GetScene().dialog = d
end sub

sub onEmailDialog(e as object)
    d = e.GetRoSGNode()
    if d.buttonSelected <> 0
        d.close = true
        return
    end if
    email = d.text.Trim()
    if Instr(1, email, "@") = 0 or Instr(1, email, ".") = 0
        d.message = ["That doesn't look like an email address. Check it and try again."]
        return
    end if
    m.email = email
    d.close = true
    m.status.text = "Sending a code to " + email + "…"
    RunTask("emailStart", { email: email }, "onEmailSent")
end sub

sub onEmailSent(e as object)
    r = e.GetData()
    if not r.ok
        m.status.text = r.error
        return
    end if
    m.status.text = "We emailed a code to " + m.email + "."
    askCode("We emailed a code to " + m.email + ". Type it here.")
end sub

sub askCode(message as string)
    d = KeyboardDialog("Enter the code", message, "123456", "Sign in")
    d.ObserveField("buttonSelected", "onCodeDialog")
    d.ObserveField("wasClosed", "onDialogClosed")
    m.top.GetScene().dialog = d
end sub

sub onCodeDialog(e as object)
    d = e.GetRoSGNode()
    if d.buttonSelected <> 0
        d.close = true
        return
    end if
    token = d.text.Trim().Replace(" ", "")
    if Len(token) < 6 then return
    d.close = true
    m.status.text = "Signing in…"
    RunTask("emailVerify", { email: m.email, token: token }, "onVerified")
end sub

sub onVerified(e as object)
    r = e.GetData()
    if r.ok
        stopAll()
        m.top.signedIn = true
    else
        askCode(r.error)
    end if
end sub

sub onDialogClosed()
    focusIn()
end sub
