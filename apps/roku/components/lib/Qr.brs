' A small QR code encoder: byte mode, error correction level M, versions 1 to 6
' (up to 106 bytes), enough for the sign-in link. QrMatrix returns rows of
' booleans (true = dark). Follows the QR spec as in Nayuki's reference encoder.

function QrMatrix(text as string) as dynamic
    ' Blocks per version at level M: [data codewords per block, blocks, EC codewords per block].
    specs = [invalid, [16, 1, 10], [28, 1, 16], [44, 1, 26], [32, 2, 18], [43, 2, 24], [27, 4, 16]]
    data = CreateObject("roByteArray")
    data.FromAsciiString(text)
    version = 0
    for v = 1 to 6
        if version = 0 and specs[v][0] * specs[v][1] >= data.Count() + 2 then version = v
    end for
    if version = 0 then return invalid
    spec = specs[version]
    capacity = spec[0] * spec[1]

    ' Bits: mode, length, data, terminator, then pad bytes.
    bits = []
    QrPushBits(bits, 4, 4)
    QrPushBits(bits, data.Count(), 8)
    for i = 0 to data.Count() - 1
        QrPushBits(bits, data[i], 8)
    end for
    term = capacity * 8 - bits.Count()
    if term > 4 then term = 4
    for i = 1 to term
        bits.Push(0)
    end for
    while bits.Count() mod 8 <> 0
        bits.Push(0)
    end while
    codewords = []
    for i = 0 to bits.Count() - 1 step 8
        b = 0
        for j = 0 to 7
            b = b * 2 + bits[i + j]
        end for
        codewords.Push(b)
    end for
    pad = 236
    while codewords.Count() < capacity
        codewords.Push(pad)
        if pad = 236 then pad = 17 else pad = 236
    end while

    ' Error correction per block, then interleave.
    gf = QrGf()
    gen = QrGenerator(spec[2], gf)
    blocks = []
    eccs = []
    for b = 0 to spec[1] - 1
        block = []
        for i = 0 to spec[0] - 1
            block.Push(codewords[b * spec[0] + i])
        end for
        blocks.Push(block)
        eccs.Push(QrRemainder(block, gen, gf))
    end for
    final = []
    for i = 0 to spec[0] - 1
        for b = 0 to spec[1] - 1
            final.Push(blocks[b][i])
        end for
    end for
    for i = 0 to spec[2] - 1
        for b = 0 to spec[1] - 1
            final.Push(eccs[b][i])
        end for
    end for

    size = version * 4 + 17
    q = { size: size, mods: [], fn: [] }
    for i = 0 to size * size - 1
        q.mods.Push(false)
        q.fn.Push(false)
    end for
    QrFunctionPatterns(q, version)
    QrPlaceData(q, final)

    ' Try every mask and keep the one with the lowest penalty.
    best = 0
    bestScore = -1
    for mask = 0 to 7
        QrApplyMask(q, mask)
        QrFormatBits(q, mask)
        score = QrPenalty(q)
        if bestScore < 0 or score < bestScore
            bestScore = score
            best = mask
        end if
        QrApplyMask(q, mask)
    end for
    QrApplyMask(q, best)
    QrFormatBits(q, best)

    rows = []
    for y = 0 to size - 1
        row = []
        for x = 0 to size - 1
            row.Push(q.mods[y * size + x])
        end for
        rows.Push(row)
    end for
    return rows
end function

function QrXor(a as integer, b as integer) as integer
    return (a or b) and (not (a and b))
end function

sub QrPushBits(bits as object, value as integer, count as integer)
    for i = count - 1 to 0 step -1
        bits.Push((value >> i) and 1)
    end for
end sub

function QrGf() as object
    gExp = []
    gLog = []
    for i = 0 to 255
        gLog.Push(0)
    end for
    x = 1
    for i = 0 to 254
        gExp.Push(x)
        gLog[x] = i
        x = x * 2
        if x >= 256 then x = QrXor(x, 285)
    end for
    return { exp: gExp, log: gLog }
end function

function QrMul(a as integer, b as integer, gf as object) as integer
    if a = 0 or b = 0 then return 0
    return gf.exp[(gf.log[a] + gf.log[b]) mod 255]
end function

' Generator polynomial coefficients for `degree` EC codewords, highest power first (leading 1 left out).
function QrGenerator(degree as integer, gf as object) as object
    result = []
    for i = 1 to degree
        result.Push(0)
    end for
    result[degree - 1] = 1
    root = 1
    for i = 0 to degree - 1
        for j = 0 to degree - 1
            result[j] = QrMul(result[j], root, gf)
            if j + 1 < degree then result[j] = QrXor(result[j], result[j + 1])
        end for
        root = QrMul(root, 2, gf)
    end for
    return result
end function

function QrRemainder(data as object, gen as object, gf as object) as object
    degree = gen.Count()
    result = []
    for i = 1 to degree
        result.Push(0)
    end for
    for each b in data
        factor = QrXor(b, result[0])
        result.Shift()
        result.Push(0)
        for i = 0 to degree - 1
            result[i] = QrXor(result[i], QrMul(gen[i], factor, gf))
        end for
    end for
    return result
end function

sub QrSet(q as object, x as integer, y as integer, dark as boolean)
    q.mods[y * q.size + x] = dark
    q.fn[y * q.size + x] = true
end sub

sub QrFunctionPatterns(q as object, version as integer)
    size = q.size
    for i = 0 to size - 1
        QrSet(q, 6, i, i mod 2 = 0)
        QrSet(q, i, 6, i mod 2 = 0)
    end for
    for each c in [[3, 3], [size - 4, 3], [3, size - 4]]
        for dy = -4 to 4
            for dx = -4 to 4
                x = c[0] + dx
                y = c[1] + dy
                if x >= 0 and x < size and y >= 0 and y < size
                    d = Abs(dx)
                    if Abs(dy) > d then d = Abs(dy)
                    QrSet(q, x, y, d <> 2 and d <> 4)
                end if
            end for
        end for
    end for
    if version >= 2
        far = version * 4 + 10
        for each a in [[6, far], [far, 6], [far, far]]
            if not (a[0] = 6 and a[1] = 6)
                isCorner = (a[0] = 6 and a[1] = far) or (a[0] = far and a[1] = 6)
                if not isCorner
                    for dy = -2 to 2
                        for dx = -2 to 2
                            d = Abs(dx)
                            if Abs(dy) > d then d = Abs(dy)
                            QrSet(q, a[0] + dx, a[1] + dy, d <> 1)
                        end for
                    end for
                end if
            end if
        end for
    end if
    ' Reserve the format areas (filled in later) and the dark module.
    QrFormatBits(q, 0)
end sub

sub QrFormatBits(q as object, mask as integer)
    size = q.size
    data = mask ' level M is 00
    remd = data
    for i = 0 to 9
        remd = QrXor(remd << 1, ((remd >> 9) * 1335))
    end for
    bits = QrXor((data << 10) or remd, 21522)
    for i = 0 to 5
        QrSet(q, 8, i, QrBit(bits, i))
    end for
    QrSet(q, 8, 7, QrBit(bits, 6))
    QrSet(q, 8, 8, QrBit(bits, 7))
    QrSet(q, 7, 8, QrBit(bits, 8))
    for i = 9 to 14
        QrSet(q, 14 - i, 8, QrBit(bits, i))
    end for
    for i = 0 to 7
        QrSet(q, size - 1 - i, 8, QrBit(bits, i))
    end for
    for i = 8 to 14
        QrSet(q, 8, size - 15 + i, QrBit(bits, i))
    end for
    QrSet(q, 8, size - 8, true)
end sub

sub QrPlaceData(q as object, codewords as object)
    size = q.size
    i = 0
    total = codewords.Count() * 8
    right = size - 1
    while right >= 1
        if right = 6 then right = 5
        for vert = 0 to size - 1
            for j = 0 to 1
                x = right - j
                upward = ((right + 1) and 2) = 0
                y = vert
                if upward then y = size - 1 - vert
                idx = y * size + x
                if not q.fn[idx] and i < total
                    q.mods[idx] = ((codewords[i >> 3] >> (7 - (i and 7))) and 1) = 1
                    i = i + 1
                end if
            end for
        end for
        right = right - 2
    end while
end sub

sub QrApplyMask(q as object, mask as integer)
    size = q.size
    for y = 0 to size - 1
        for x = 0 to size - 1
            idx = y * size + x
            if not q.fn[idx]
                flip = false
                if mask = 0 then flip = (x + y) mod 2 = 0
                if mask = 1 then flip = y mod 2 = 0
                if mask = 2 then flip = x mod 3 = 0
                if mask = 3 then flip = (x + y) mod 3 = 0
                if mask = 4 then flip = (Int(x / 3) + Int(y / 2)) mod 2 = 0
                if mask = 5 then flip = (x * y) mod 2 + (x * y) mod 3 = 0
                if mask = 6 then flip = ((x * y) mod 2 + (x * y) mod 3) mod 2 = 0
                if mask = 7 then flip = ((x + y) mod 2 + (x * y) mod 3) mod 2 = 0
                if flip then q.mods[idx] = not q.mods[idx]
            end if
        end for
    end for
end sub

' The spec's penalty score (rules 1, 2 and 4, and a simple rule 3), lower is better.
function QrPenalty(q as object) as integer
    size = q.size
    score = 0
    dark = 0
    for pass = 0 to 1
        for a = 0 to size - 1
            streak = 0
            last = false
            line = ""
            for b = 0 to size - 1
                if pass = 0 then v = q.mods[a * size + b] else v = q.mods[b * size + a]
                if v
                    line = line + "1"
                    if pass = 0 then dark = dark + 1
                else
                    line = line + "0"
                end if
                if b > 0 and v = last
                    streak = streak + 1
                    if streak = 5 then score = score + 3
                    if streak > 5 then score = score + 1
                else
                    streak = 1
                end if
                last = v
            end for
            at = 1
            while true
                f = Instr(at, line, "1011101")
                if f = 0 then exit while
                before = ""
                if f > 4 then before = Mid(line, f - 4, 4)
                after = Mid(line, f + 7, 4)
                if before = "0000" or after = "0000" then score = score + 40
                at = f + 1
            end while
        end for
    end for
    for y = 0 to size - 2
        for x = 0 to size - 2
            c = q.mods[y * size + x]
            if c = q.mods[y * size + x + 1] and c = q.mods[(y + 1) * size + x] and c = q.mods[(y + 1) * size + x + 1] then score = score + 3
        end for
    end for
    total = size * size
    k = Int(Abs(dark * 20 - total * 10) / total)
    score = score + k * 10
    return score
end function

function QrBit(v as integer, i as integer) as boolean
    return ((v >> i) and 1) = 1
end function
