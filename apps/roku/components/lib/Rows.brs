' Rows of posters and game cards in a RowList, filled in as each row's data arrives.

function PosterSize() as object
    return [230, 345]
end function

function GameSize() as object
    return [460, 250]
end function

sub SetupRowList(rl as object, width as integer, height as integer)
    rl.itemComponentName = "CardItem"
    rl.itemSize = [width, 420]
    rl.rowItemSize = [PosterSize()]
    rl.rowItemSpacing = [[24, 0]]
    rl.itemSpacing = [0, 40]
    rl.numRows = 3
    rl.showRowLabel = [true]
    rl.rowLabelOffset = [[0, 14]]
    rl.rowLabelColor = "0xF4F1ECFF"
    rl.rowLabelFont = "font:MediumBoldSystemFont"
    rl.focusBitmapUri = "pkg:/images/ring.9.png"
    rl.focusBitmapBlendColor = "0xFFFFFFFF"
    rl.rowFocusAnimationStyle = "floatingFocus"
    rl.vertFocusAnimationStyle = "fixedFocus"
    rl.drawFocusFeedback = true
    rl.clippingRect = [-60, -60, width + 120, height + 60]
end sub

function TitleNode(t as object, rowId = "" as string) as object
    n = CreateObject("roSGNode", "ContentNode")
    n.title = t.name
    n.HDPosterUrl = PosterUrl(t.posterPath, "w342")
    n.AddFields({ cardType: "poster", payload: { type: "title", title: t, rowId: rowId } })
    return n
end function

function GameNode(g as object) as object
    n = CreateObject("roSGNode", "ContentNode")
    n.title = g.homeTeamName + " v " + g.awayTeamName
    n.AddFields({ cardType: "game", payload: g })
    return n
end function

' slots: key -> {key, name, cardType, titles or games, rowId, version}. order: the keys, top to bottom.
sub RenderSlots(rl as object, order as object, slots as object)
    content = rl.content
    fresh = content = invalid
    if fresh then content = CreateObject("roSGNode", "ContentNode")
    visible = []
    for each key in order
        s = slots[key]
        if s <> invalid and SlotCount(s) > 0 then visible.Push(s)
    end for
    keep = {}
    for each s in visible
        keep[s.key] = true
    end for
    for i = content.GetChildCount() - 1 to 0 step -1
        if not keep.DoesExist(content.GetChild(i).id) then content.RemoveChildIndex(i)
    end for
    sizes = []
    heights = []
    for i = 0 to visible.Count() - 1
        s = visible[i]
        node = invalid
        at = -1
        for j = 0 to content.GetChildCount() - 1
            if content.GetChild(j).id = s.key
                node = content.GetChild(j)
                at = j
            end if
        end for
        if node = invalid
            node = CreateObject("roSGNode", "ContentNode")
            node.id = s.key
            node.AddFields({ version: -1 })
            FillRow(node, s)
            content.InsertChild(node, i)
        else
            if node.version <> s.version then FillRow(node, s)
            if at <> i
                content.RemoveChildIndex(at)
                content.InsertChild(node, i)
            end if
        end if
        if s.cardType = "game"
            sizes.Push(GameSize())
            heights.Push(GameSize()[1] + 70)
        else
            sizes.Push(PosterSize())
            heights.Push(PosterSize()[1] + 70)
        end if
    end for
    rl.rowItemSize = sizes
    rl.rowHeights = heights
    if fresh and visible.Count() > 0 then rl.content = content
end sub

function SlotCount(s as object) as integer
    if s.cardType = "game" then return Arr(s.games).Count()
    return Arr(s.titles).Count()
end function

sub FillRow(node as object, s as object)
    node.title = s.name
    node.version = s.version
    node.RemoveChildrenIndex(node.GetChildCount(), 0)
    if s.cardType = "game"
        for each g in s.games
            node.AppendChild(GameNode(g))
        end for
    else
        rowId = ""
        if s.rowId <> invalid then rowId = s.rowId
        for each t in s.titles
            node.AppendChild(TitleNode(t, rowId))
        end for
    end if
end sub

' The item under the RowList's focus, or invalid.
function FocusedItem(rl as object) as dynamic
    f = rl.rowItemFocused
    if f = invalid or rl.content = invalid then return invalid
    row = rl.content.GetChild(f[0])
    if row = invalid then return invalid
    return row.GetChild(f[1])
end function

function SelectedItem(rl as object) as dynamic
    f = rl.rowItemSelected
    if f = invalid or rl.content = invalid then return invalid
    row = rl.content.GetChild(f[0])
    if row = invalid then return invalid
    return row.GetChild(f[1])
end function
