import { marked } from "marked"
import { describe, expect, it } from "vitest"

import { htmlToMarkdown } from "@/lib/markdown-paste"

describe("htmlToMarkdown", () => {
  describe("inline formatting", () => {
    it.each([
      ["<b>wolves</b>", "**wolves**"],
      ["<strong>wolves</strong>", "**wolves**"],
      ["<i>wolves</i>", "*wolves*"],
      ["<em>wolves</em>", "*wolves*"],
      ["<s>wolves</s>", "~~wolves~~"],
      ["<strike>wolves</strike>", "~~wolves~~"],
      ["<del>wolves</del>", "~~wolves~~"],
      ["<i><b>wolves</b></i>", "***wolves***"],
      ['<span style="font-weight:700">wolves</span>', "**wolves**"],
      ['<span style="font-weight: bold">wolves</span>', "**wolves**"],
      ['<span style="font-style:italic">wolves</span>', "*wolves*"],
      ['<span style="text-decoration:line-through">wolves</span>', "~~wolves~~"],
      ["<code>roll 1d20</code>", "`roll 1d20`"],
    ])("turns %s into %s", (html, markdown) => {
      expect(htmlToMarkdown(html)).toBe(markdown)
    })

    it("nests formatting that starts inside other formatting", () => {
      expect(htmlToMarkdown("<b>raised <i>by</i> wolves</b>")).toBe("**raised *by* wolves**")
    })

    it("joins neighbouring runs with the same formatting", () => {
      expect(htmlToMarkdown('<span style="font-weight:700">raised </span><span style="font-weight:700">by</span> wolves')).toBe(
        "**raised by** wolves"
      )
    })

    it("keeps spaces outside the markers, where Markdown needs them", () => {
      expect(htmlToMarkdown("raised<b> by </b>wolves")).toBe("raised **by** wolves")
    })

    it("lets a style turn off the bold its tag gives", () => {
      expect(htmlToMarkdown('<b style="font-weight:normal">raised <span style="font-weight:700">by</span> wolves</b>')).toBe(
        "raised **by** wolves"
      )
    })

    it("keeps the text of underlined words, which Markdown has no marker for", () => {
      expect(htmlToMarkdown("<u>raised</u> by <b>wolves</b>")).toBe("raised by **wolves**")
    })

    it("collapses white space as a browser would show it", () => {
      expect(htmlToMarkdown("<p>raised\n\t by  <b>wolves</b>\u00a0 today</p>")).toBe("raised by **wolves** today")
    })

    it("keeps a line break inside a paragraph", () => {
      expect(htmlToMarkdown("<p><b>Raised</b> by wolves <br>in the north</p>")).toBe("**Raised** by wolves\nin the north")
    })

    it("uses enough backticks to hold a backtick in code", () => {
      expect(htmlToMarkdown("<code>a`b</code>")).toBe("``a`b``")
    })
  })

  describe("where markers meet", () => {
    it.each([
      ["bold ends where italic carries on", "<b>a<i>b</i></b><i>c</i>", "__a*b*__*c*", "<strong>a<em>b</em></strong><em>c</em>"],
      ["italic ends where bold carries on", "<i>a<b>b</b></i><b>c</b>", "_a**b**_**c**", "<em>a<strong>b</strong></em><strong>c</strong>"],
      [
        "the reopened mark starts at the edge of the text",
        "x<b>a<i>b</i></b><i>c</i>",
        "x**a*b***_c_",
        "x<strong>a<em>b</em></strong><em>c</em>",
      ],
      [
        "both marks start or end inside a word",
        "x<b>a<i>b</i></b><i>c</i>y",
        "x**a*b***​*c*y",
        "x<strong>a<em>b</em></strong>​<em>c</em>y",
      ],
      ["bold text ending in punctuation runs into a word", "<b>Note:</b>Bring rope", "**Note**:Bring rope", "<strong>Note</strong>:Bring rope"],
      ["a word runs into bold text starting with punctuation", "Bring<b>:rope</b>", "Bring:**rope**", "Bring:<strong>rope</strong>"],
      ["the punctuation is all the inner mark holds", "<b>Note<i>:</i></b>Bring", "**Note**:Bring", "<strong>Note</strong>:Bring"],
      ["punctuation is followed by a space", "<b>Note:</b> Bring rope", "**Note:** Bring rope", "<strong>Note:</strong> Bring rope"],
    ])("keeps formatting that reads back when %s", (_case, html, markdown, rendered) => {
      expect(htmlToMarkdown(html)).toBe(markdown)
      expect(marked.parseInline(markdown)).toBe(rendered)
    })

    it("drops formatting that holds only punctuation between words", () => {
      expect(htmlToMarkdown("Bring<b>:</b>rope, <i>now</i>")).toBe("Bring:rope, *now*")
    })
  })

  describe("escaping", () => {
    it("escapes characters that would otherwise become formatting", () => {
      expect(htmlToMarkdown("<b>2 * 3</b> [x] ~y~ a|b `z` <i>\\</i> <br>_under_ snake_case")).toBe(
        "**2 \\* 3** \\[x\\] \\~y\\~ a\\|b \\`z\\` *\\\\*\n\\_under\\_ snake_case"
      )
    })

    it("escapes HTML tags and entities written as text", () => {
      expect(htmlToMarkdown("<b>&lt;span&gt;</b> &amp;amp; 1 &lt; 2")).toBe("**\\<span>** \\&amp; 1 < 2")
    })

    it.each([
      ["# Not a heading", "\\# Not a heading"],
      ["> Not a quote", "\\> Not a quote"],
      ["- Not a list", "\\- Not a list"],
      ["+ Not a list", "\\+ Not a list"],
      ["1986. A fine year", "1986\\. A fine year"],
      ["---", "\\---"],
      ["===", "\\==="],
    ])("escapes %s at the start of a line", (text, escaped) => {
      expect(htmlToMarkdown(`<p><b>Bold</b></p><p>${text}</p><p><b>Bold</b><br>${text}</p>`)).toBe(
        `**Bold**\n\n${escaped}\n\n**Bold**\n${escaped}`
      )
    })

    it("leaves those characters alone elsewhere in a line", () => {
      expect(htmlToMarkdown("<b>Rolls</b> # - + > 3. ---")).toBe("**Rolls** # - + > 3. ---")
    })
  })

  describe("blocks", () => {
    it.each([1, 2, 3, 4, 5, 6])("turns an h%i into a heading", (level) => {
      expect(htmlToMarkdown(`<h${level}>Origins</h${level}><p>Raised by wolves</p>`)).toBe(`${"#".repeat(level)} Origins\n\nRaised by wolves`)
    })

    it("leaves out bold in a heading, which shows bold anyway, and keeps it on one line", () => {
      expect(htmlToMarkdown('<h2><span style="font-weight:700">Raised</span> by <i>wolves</i><br>long ago</h2>')).toBe(
        "## Raised by *wolves* long ago"
      )
    })

    it("separates paragraphs with a blank line, and drops empty ones", () => {
      expect(htmlToMarkdown("<p><b>One</b></p><p> </p><p><br></p><div>Two</div>")).toBe("**One**\n\nTwo")
    })

    it("turns lists into Markdown lists, nesting under the item they follow", () => {
      expect(htmlToMarkdown("<ul><li>Bram<ul><li>his dog</li></ul></li><li>Sera</li></ul>")).toBe("- Bram\n  - his dog\n- Sera")
    })

    it("numbers an ordered list from its start", () => {
      expect(htmlToMarkdown('<ol start="3"><li>Bram<ol><li>his dog</li></ol></li><li>Sera</li></ol>')).toBe(
        "3. Bram\n   1. his dog\n4. Sera"
      )
    })

    it("puts a list that sits straight in another list under the item before it", () => {
      expect(htmlToMarkdown("<ul><li>Bram</li><ul><li>his dog</li></ul><li>Sera</li></ul>")).toBe("- Bram\n  - his dog\n- Sera")
    })

    it("keeps each line of a list item indented under it", () => {
      expect(htmlToMarkdown("<ol><li>Bram<br>the smith</li></ol>")).toBe("1. Bram\n   the smith")
    })

    it("turns a blockquote into a quote", () => {
      expect(htmlToMarkdown("<blockquote><p>Run.</p><p>Now.</p></blockquote>")).toBe("> Run.\n>\n> Now.")
    })

    it("fences preformatted text, keeping its spacing and Markdown characters", () => {
      expect(htmlToMarkdown("<pre><code>if (a) {\n  *b*\n}</code></pre>")).toBe("```\nif (a) {\n  *b*\n}\n```")
    })

    it("uses a longer fence when the code holds one", () => {
      expect(htmlToMarkdown("<pre>```\nx\n```</pre>")).toBe("````\n```\nx\n```\n````")
    })

    it("turns a horizontal rule into a thematic break", () => {
      expect(htmlToMarkdown("<p>One</p><hr><p>Two</p>")).toBe("One\n\n---\n\nTwo")
    })
  })

  describe("tables", () => {
    it("turns a table into a Markdown table, with its first row as the header", () => {
      expect(htmlToMarkdown("<table><tr><td><p>Name</p></td><td>Role</td></tr><tr><td><b>Bram</b></td><td>Smith | guard</td></tr></table>")).toBe(
        "| Name | Role |\n| --- | --- |\n| **Bram** | Smith \\| guard |"
      )
    })

    it("takes the header from the head, and pads short rows", () => {
      expect(
        htmlToMarkdown("<table><thead><tr><th>Name</th><th>Role</th><th>Home</th></tr></thead><tbody><tr><td>Bram</td></tr></tbody></table>")
      ).toBe("| Name | Role | Home |\n| --- | --- | --- |\n| Bram |  |  |")
    })

    it("keeps the contents of a cell on one line", () => {
      expect(htmlToMarkdown("<table><tr><td><p>Bram</p><p>the smith</p></td><td>a<br>b</td></tr></table>")).toBe(
        "| Bram the smith | a b |\n| --- | --- |"
      )
    })

    it("lays out a table that holds another table as the blocks it contains", () => {
      expect(htmlToMarkdown("<table><tr><td><h1>Menu</h1><table><tr><td>Ale</td></tr></table></td></tr></table>")).toBe(
        "# Menu\n\n| Ale |\n| --- |"
      )
    })
  })

  describe("links and images", () => {
    it("turns a link into a Markdown link, keeping its formatting", () => {
      expect(htmlToMarkdown('See <a href="https://example.com/map">the <b>map</b></a>.')).toBe("See [the **map**](https://example.com/map).")
    })

    it("keeps formatting around a link", () => {
      expect(htmlToMarkdown('<b>See <a href="https://example.com/map">the map</a> first</b>')).toBe("**See [the map](https://example.com/map) first**")
    })

    it("encodes characters that would end the link's address early", () => {
      expect(htmlToMarkdown('<a href="https://example.com/a (b)|c d">map</a>')).toBe("[map](https://example.com/a%20%28b%29%7Cc%20d)")
    })

    it.each([
      ["mailto:bram@example.com", "**Smith:** [Bram](mailto:bram@example.com)"],
      ["javascript:alert(1)", "**Smith:** Bram"],
      ["/relative/path", "**Smith:** Bram"],
      ["#section", "**Smith:** Bram"],
    ])("links to %s only if it is a web or email address", (href, markdown) => {
      expect(htmlToMarkdown(`<b>Smith:</b> <a href="${href}">Bram</a>`)).toBe(markdown)
    })

    it("leaves out a link with no text", () => {
      expect(htmlToMarkdown('<b>Bram</b><a href="https://example.com"> </a>')).toBe("**Bram**")
    })

    it("keeps an image at an https address", () => {
      expect(htmlToMarkdown('<img src="https://example.com/map.png" alt="The [old] map">')).toBe("![The \\[old\\] map](https://example.com/map.png)")
    })

    it.each([
      "data:image/png;base64,iVBORw0KGgo=",
      "http://example.com/map.png",
      "blob:https://example.com/1234",
      "file:///C:/Users/bram/map.png",
    ])("leaves out an image at %s", (src) => {
      expect(htmlToMarkdown(`<p><b>Map</b></p><p><img src="${src}" alt="Map"></p>`)).toBe("**Map**")
    })

    it("keeps a linked image", () => {
      expect(htmlToMarkdown('<a href="https://example.com"><img src="https://example.com/map.png" alt=""></a>')).toBe(
        "[![](https://example.com/map.png)](https://example.com)"
      )
    })
  })

  describe("when the plain text would do as well", () => {
    it.each([
      ["plain paragraphs", "<p>Raised by wolves</p><p>in the north</p>"],
      ["Markdown from a text editor", '<div style="white-space: pre;"><div><span style="color:#569cd6">**Raised**</span> by wolves</div></div>'],
      ["only an image it leaves out", '<img src="data:image/png;base64,iVBORw0KGgo=">'],
      ["nothing", ""],
    ])("gives null for %s", (_, html) => {
      expect(htmlToMarkdown(html)).toBeNull()
    })
  })

  it("ignores what a page shows no text for", () => {
    expect(
      htmlToMarkdown(
        "<html><head><title>Map</title><style>b{color:red}</style></head><body><!--StartFragment--><script>alert(1)</script>" +
          "<noscript>No script</noscript><b>Bram</b><button>Share</button><svg><text>Logo</text></svg><!--EndFragment--></body></html>"
      )
    ).toBe("**Bram**")
  })

  describe("from LibreOffice Writer", () => {
    // Its clipboard HTML comes from its HTML export, which gave this
    const exported = `<!DOCTYPE html>
<html>
<head>
	<meta http-equiv="content-type" content="text/html; charset=utf-8"/>
	<title></title>
	<meta name="generator" content="LibreOffice 26.8.3.1 (Linux)"/>
	<style type="text/css">
		p { margin-bottom: 0.1in; line-height: 115%; background: transparent }
		h1.western { font-weight: bold; font-size: 18pt; font-family: "Liberation Sans", sans-serif }
	</style>
</head>
<body lang="en-US" link="#000080" vlink="#800000" dir="ltr"><h1 class="western">
Origins</h1>
<p style="line-height: 100%; margin-bottom: 0in">Raised by <b>wolves</b>
in the <i>north</i>, <strike>never</strike> <i><b>both</b></i> <u>under</u>
2 * 3 #tag [x]<br/>
second line</p>
<h2 class="western">Allies</h2>
<ol>
	<li><p style="line-height: 100%; margin-bottom: 0in">Bram</p>
	<ol>
		<li><p style="line-height: 100%; margin-bottom: 0in">his dog</p></li>
	</ol>
	<li><p style="line-height: 100%; margin-bottom: 0in">Sera</p></li>
</ol>
<p style="line-height: 100%; margin-bottom: 0in">See <a href="https://example.com/map">the
map</a>.</p>
<blockquote>A quoted line.</blockquote>
<p style="margin-left: 0.39in; line-height: 100%; margin-bottom: 0in">
Indented para.</p>
<table width="100%" cellpadding="0" cellspacing="0">
	<col width="128*"/>
	<col width="128*"/>
	<tr valign="top">
		<td width="50%" style="border: none; padding: 0in"><p>Name</p>
		</td>
		<td width="50%" style="border: none; padding: 0in"><p>Role</p>
		</td>
	</tr>
	<tr valign="top">
		<td width="50%" style="border: none; padding: 0in"><p><b>Bram</b></p>
		</td>
		<td width="50%" style="border: none; padding: 0in"><p>Smith | guard</p>
		</td>
	</tr>
</table>
<p style="line-height: 100%; margin-bottom: 0in"><br/>

</p>
</body>
</html>`

    it("keeps its headings, formatting, lists, link, quote and table", () => {
      expect(htmlToMarkdown(exported)).toBe(
        [
          "# Origins",
          "Raised by **wolves** in the *north*, ~~never~~ ***both*** under 2 \\* 3 #tag \\[x\\]\nsecond line",
          "## Allies",
          "1. Bram\n   1. his dog\n2. Sera",
          "See [the map](https://example.com/map).",
          "> A quoted line.",
          "Indented para.",
          "| Name | Role |\n| --- | --- |\n| **Bram** | Smith \\| guard |",
        ].join("\n\n")
      )
    })
  })

  describe("from Google Docs", () => {
    const span = (style: string, text: string) => `<span style="font-size:11pt;font-family:Arial,sans-serif;${style}">${text}</span>`
    const copied =
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff-1234-5678-9abcdef01234">' +
      `<h1 dir="ltr" style="line-height:1.38;margin-top:20pt;margin-bottom:6pt;"><span style="font-size:20pt;font-weight:400;">Origins</span></h1>` +
      `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">${span("font-weight:400;", "Raised by ")}${span("font-weight:700;", "wolves")}${span("font-weight:400;", " in the ")}${span("font-weight:400;font-style:italic;", "north")}${span("font-weight:400;text-decoration:line-through;", "never")}</p>` +
      "<br>" +
      '<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">' +
      `<li dir="ltr" aria-level="1" style="list-style-type:disc;"><p dir="ltr" role="presentation">${span("font-weight:400;", "Bram")}</p></li>` +
      '<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">' +
      `<li dir="ltr" aria-level="2" style="list-style-type:circle;"><p dir="ltr" role="presentation">${span("font-weight:400;", "his dog")}</p></li>` +
      "</ul>" +
      `<li dir="ltr" aria-level="1" style="list-style-type:disc;"><p dir="ltr" role="presentation">${span("font-weight:400;", "Sera")}</p></li>` +
      "</ul>" +
      `<p dir="ltr"><a href="https://example.com/map" style="text-decoration:none;">${span("color:#1155cc;font-weight:400;text-decoration:underline;", "the map")}</a></p>` +
      '<div dir="ltr" style="margin-left:0pt;" align="left"><table style="border:none;border-collapse:collapse;"><colgroup><col width="100"><col width="100"></colgroup><tbody>' +
      `<tr style="height:0pt"><td style="border-left:solid #000000 1pt;"><p dir="ltr">${span("font-weight:400;", "Name")}</p></td><td><p dir="ltr">${span("font-weight:400;", "Role")}</p></td></tr>` +
      `<tr style="height:0pt"><td><p dir="ltr">${span("font-weight:700;", "Bram")}</p></td><td><p dir="ltr">${span("font-weight:400;", "Smith")}</p></td></tr>` +
      "</tbody></table></div>" +
      `<p dir="ltr"><span style="font-size:11pt;font-weight:400;"><span style="border:none;display:inline-block;overflow:hidden;width:100px;height:100px;"><img src="https://lh7-rt.googleusercontent.com/docsz/AD_4nXabc" width="100" height="100"></span></span></p>` +
      "</b>"

    it("reads its formatting from styles, not from the bold it wraps everything in", () => {
      expect(htmlToMarkdown(copied)).toBe(
        [
          "# Origins",
          "Raised by **wolves** in the *north*~~never~~",
          "- Bram\n  - his dog\n- Sera",
          "[the map](https://example.com/map)",
          "| Name | Role |\n| --- | --- |\n| **Bram** | Smith |",
          "![](https://lh7-rt.googleusercontent.com/docsz/AD_4nXabc)",
        ].join("\n\n")
      )
    })
  })

  describe("from Microsoft Word", () => {
    const bullet = (list: number, level: number, marker: string, text: string) =>
      `<p class=MsoListParagraphCxSpMiddle style='margin-left:${level * 0.5}in;text-indent:-.25in;mso-list:l${list - 1} level${level} lfo${list}'>` +
      `<![if !supportLists]><span style='font-family:Symbol;mso-fareast-font-family:Symbol'><span style='mso-list:Ignore'>${marker}` +
      `<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>${text}<o:p></o:p></p>`
    const copied =
      "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'>" +
      "<head><meta name=Generator content='Microsoft Word 15'><!--[if gte mso 9]><xml><w:WordDocument></w:WordDocument></xml><![endif]-->" +
      "<style><!-- p.MsoNormal {margin:0in;} --></style></head><body lang=EN-US style='tab-interval:.5in'><!--StartFragment-->" +
      "<h1>Origins<o:p></o:p></h1>" +
      "<p class=MsoNormal>Raised by <b>wolves</b> in the <i>north</i>, <s>never</s><o:p></o:p></p>" +
      bullet(1, 1, "·", "Bram") +
      bullet(1, 2, "o", "his dog") +
      bullet(1, 1, "·", "Sera") +
      "<p class=MsoNormal><o:p>&nbsp;</o:p></p>" +
      bullet(2, 1, "1.", "First") +
      bullet(2, 2, "a.", "sooner") +
      bullet(2, 1, "2.", "Second") +
      "<p class=MsoNormal><a href=\"https://example.com/map\">the map</a><o:p></o:p></p>" +
      "<table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0><tr><td width=312 valign=top><p class=MsoNormal><b>Name</b><o:p></o:p></p></td>" +
      "<td width=312 valign=top><p class=MsoNormal>Role<o:p></o:p></p></td></tr></table>" +
      '<p class=MsoNormal><img width=100 height=100 src="file:///C:/Users/bram/AppData/Local/Temp/msohtmlclip1/01/clip_image001.png"></p>' +
      "<!--EndFragment--></body></html>"

    it("turns its list paragraphs into lists, numbered where their marker is", () => {
      expect(htmlToMarkdown(copied)).toBe(
        [
          "# Origins",
          "Raised by **wolves** in the *north*, ~~never~~",
          "- Bram\n  - his dog\n- Sera",
          "1. First\n   1. sooner\n2. Second",
          "[the map](https://example.com/map)",
          "| **Name** | Role |\n| --- | --- |",
        ].join("\n\n")
      )
    })
  })
})
