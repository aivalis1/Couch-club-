' Starting a DataTask from a screen. The callback gets the task's response event.
function RunTask(op as string, params as object, callback as string, id = "" as string) as object
    if m.tasks = invalid then m.tasks = {}
    t = CreateObject("roSGNode", "DataTask")
    t.request = { op: op, id: id, params: params }
    t.ObserveField("response", callback)
    t.control = "RUN"
    key = op + ":" + id
    m.tasks[key] = t
    return t
end function

' Asks the scene to open something: {type: "title", title} or {type: "game", game}.
sub OpenItem(item as object)
    m.top.GetScene().openRequest = item
end sub
