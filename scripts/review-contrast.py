"""WCAG contrast ratios for colors used by the reviewed interface."""
def rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))
def luminance(value):
    channels = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb(value)]
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
def ratio(a, b):
    x, y = sorted((luminance(a), luminance(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)
for fg, bg, use in [
    ("#8a83ad", "#ffffff", "secondary/help text"),
    ("#b197fc", "#ffffff", "best score"),
    ("#8a7fb8", "#ffffff", "parent link/how-to summary"),
    ("#6b6390", "#ffffff", "tagline"),
    ("#9a90ad", "#ffffff", "locked sticker text"),
    ("#9a7a40", "#ffffff", "gift lock label"),
    ("#b27a00", "#fffaf0", "title/Shine verse"),
    ("#c4bce0", "#1d1a2b", "dark-page secondary text"),
    ("#ff8c42", "#fff8ef", "light-page links"),
    ("#ff8c42", "#1d1a2b", "dark-page links"),
]:
    print(f"{use:32} {fg} on {bg}: {ratio(fg, bg):.2f}:1")
