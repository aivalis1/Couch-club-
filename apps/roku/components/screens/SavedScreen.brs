sub init()
    m.rows = m.top.FindNode("rows")
    m.message = m.top.FindNode("message")
    SetupRowList(m.rows, 1700, 800)
    m.rows.ObserveField("rowItemSelected", "onSelect")
    m.global.ObserveField("library", "render")
    m.version = 0
end sub

sub focusIn(args = invalid as dynamic)
    if m.rows.content <> invalid and m.rows.content.GetChildCount() > 0 then m.rows.SetFocus(true) else m.top.SetFocus(true)
end sub

sub reload(args = invalid as dynamic)
    RunTask("library", {}, "onLibrary")
end sub

sub onLibrary(e as object)
    r = e.GetData()
    if r.ok then m.global.library = r.data.library
end sub

sub render()
    lib = m.global.library
    entries = []
    for each k in lib
        entries.Push(lib[k])
    end for
    entries.SortBy("order")
    watching = []
    saved = []
    loved = []
    for each e in entries
        if e.watching then watching.Push(e.title)
        if e.saved then saved.Push(e.title)
        if e.loved then loved.Push(e.title)
    end for
    m.version = m.version + 1
    v = m.version
    slots = {
        watching: { key: "watching", name: "Continue watching", cardType: "poster", titles: watching, version: v }
        saved: { key: "saved", name: "Saved", cardType: "poster", titles: saved, version: v }
        loved: { key: "loved", name: "Loved", cardType: "poster", titles: loved, version: v }
    }
    RenderSlots(m.rows, ["watching", "saved", "loved"], slots)
    empty = m.rows.content = invalid or m.rows.content.GetChildCount() = 0
    m.message.visible = empty
end sub

sub onSelect()
    item = SelectedItem(m.rows)
    if item <> invalid then OpenItem(item.payload)
end sub
