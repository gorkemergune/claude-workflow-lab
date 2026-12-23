# The supplier's file

```text
sku;name;price;stock
A-1001;Desk lamp;2490;14
A-1002;"Shelf 19"" deep; grey";5900;3
#end;2
```

- The text is UTF-8, and every line ends with a carriage return and a line feed (`\r\n`).
- The first line has the names of the columns, which are always the same. Prices are in cents.
- A field can be in quotes. It can then contain semicolons and line breaks, and a quote is written as two quotes.
- If the supplier corrects a product during the day, it appears again further down. The last line of a product counts.
- The last line is `#end` with the number of product lines above it. If it is missing, or the number is different, the file isn't complete.

There are about 40,000 lines. Every field has to reach the shop exactly as it is in the file.
