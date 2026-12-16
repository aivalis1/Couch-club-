' Prints the QR code for the text in the "text" deep-link parameter, one row of 0s and 1s per line.
sub Main(args as dynamic)
    text = "https://couchclubtv.com/link-tv?code=K7Q4MDX2"
    if args <> invalid and args.text <> invalid then text = args.text
    rows = QrMatrix(text)
    for each r in rows
        line = ""
        for each c in r
            if c then line = line + "1" else line = line + "0"
        end for
        print line
    end for
end sub
