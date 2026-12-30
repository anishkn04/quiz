Inter Latin and Noto Sans Devanagari are local variable fonts from Fontsource
Variable (Inter 6.0.1 and Noto Sans Devanagari 6.0.0). Their OFL notices are
included here. The quiz and guides use the full language subsets.

`landing-ne.woff2` is a smaller subset of the same Noto font for the Nepali
language buttons and guide link. If those labels change, include their new
text when regenerating it from the repository root:

```sh
uv run --no-project --with 'fonttools[woff]' pyftsubset fonts/noto-sans-devanagari.woff2 --text='नेपाली वर्ग अनुसार प्रश्न र उत्तर' --flavor=woff2 --layout-features='*' --output-file=fonts/landing-ne.woff2
```

Check the conjuncts in प्रश्न and उत्तर and compare both button weights with
the full font. Other text falls back to the full Devanagari face.
