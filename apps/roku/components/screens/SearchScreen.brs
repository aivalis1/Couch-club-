sub init()
    m.keyboard = m.top.FindNode("keyboard")
    m.rows = m.top.FindNode("rows")
    m.hint = m.top.FindNode("hint")
    SetupRowList(m.rows, 1060, 760)
    m.rows.numRows = 2
    m.rows.ObserveField("rowItemSelected", "onSelect")
    m.keyboard.ObserveField("text", "onText")
    m.timer = m.top.FindNode("debounce")
    m.timer.ObserveField("fire", "search")
    m.slots = {}
    m.version = 0
    m.lastQuery = ""
end sub

sub focusIn(args = invalid as dynamic)
    m.keyboard.SetFocus(true)
end sub

sub onText()
    m.timer.control = "stop"
    m.timer.control = "start"
end sub

sub search()
    q = m.keyboard.text.Trim()
    if Len(q) < 2 or q = m.lastQuery then return
    m.lastQuery = q
    m.hint.text = "Searching…"
    RunTask("search", { q: q }, "onResults")
end sub

sub onResults(e as object)
    r = e.GetData()
    if not r.ok
        m.hint.text = r.error
        return
    end if
    d = r.data
    if d.q <> m.lastQuery then return
    m.version = m.version + 1
    quote = Chr(34) + d.q + Chr(34)
    m.slots = {
        shows: { key: "shows", name: "Shows for " + quote, cardType: "poster", titles: d.shows, version: m.version }
        movies: { key: "movies", name: "Movies for " + quote, cardType: "poster", titles: d.movies, version: m.version }
        titles: { key: "titles", name: "Titles", cardType: "poster", titles: d.titles, version: m.version }
    }
    ' A name like "Breaking Bad" puts the title first; a mood puts the picks first.
    order = ["shows", "movies", "titles"]
    if d.understood.Count() = 0 then order = ["titles", "shows", "movies"]
    RenderSlots(m.rows, order, m.slots)
    if m.rows.content = invalid or m.rows.content.GetChildCount() = 0
        m.hint.text = "Nothing found for " + quote + ". Try a title, or a mood like murder mystery."
    else
        m.hint.text = ""
    end if
end sub

sub onSelect()
    item = SelectedItem(m.rows)
    if item <> invalid then OpenItem(item.payload)
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if key = "right" and m.keyboard.IsInFocusChain() and m.rows.content <> invalid and m.rows.content.GetChildCount() > 0
        m.rows.SetFocus(true)
        return true
    else if key = "left" and m.rows.HasFocus()
        m.keyboard.SetFocus(true)
        return true
    end if
    return false
end function
