# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: date-picker-browser.spec.mjs >> admin holidays date picker is integrated on mobile and desktop representative pages
- Location: tests/date-picker-browser.spec.mjs:464:1

# Error details

```
Test timeout of 120000ms exceeded.
```

# Page snapshot

```yaml
- generic [ref=e3]:
  - banner [ref=e4]:
    - button "Open navigation menu" [ref=e5] [cursor=pointer]:
      - img [ref=e6]
    - generic [ref=e7]: Blue Horizon Academy
    - generic [ref=e8]: ADMIN PORTAL
  - main [ref=e9]:
    - generic [ref=e10]:
      - generic [ref=e11]:
        - heading "Holidays" [level=1] [ref=e13]
        - paragraph [ref=e14]: Manage school holidays, vacations and closure dates.
      - generic [ref=e16]:
        - generic [ref=e17]:
          - generic [ref=e18]: Academic Year
          - generic [ref=e19]:
            - combobox "Academic year" [disabled] [ref=e20]:
              - generic [ref=e21]: No academic years
              - generic [ref=e22]: ⌄
            - combobox [disabled]
        - button "Add Holiday" [ref=e23] [cursor=pointer]:
          - img [ref=e24]
          - text: Add Holiday
    - generic [ref=e25]:
      - generic [ref=e26]:
        - img [ref=e28]
        - generic [ref=e30]:
          - generic [ref=e31]: "0"
          - generic [ref=e32]: Total Holidays
          - generic [ref=e33]: All academic years
      - generic [ref=e34]:
        - img [ref=e36]
        - generic [ref=e40]:
          - generic [ref=e41]: "0"
          - generic [ref=e42]: Upcoming Holidays
          - generic [ref=e43]: Starting today or later
      - generic [ref=e44]:
        - img [ref=e46]
        - generic [ref=e51]:
          - generic [ref=e52]: "0"
          - generic [ref=e53]: Total Days Off
          - generic [ref=e54]: Calendar days covered
      - generic [ref=e55]:
        - img [ref=e57]
        - generic [ref=e61]:
          - generic "No upcoming holiday" [ref=e62]
          - generic [ref=e63]: Next Holiday
          - generic [ref=e64]: Nothing scheduled
    - generic [ref=e65]:
      - tablist "Holiday view" [ref=e66]:
        - tab "Calendar View" [selected] [ref=e67] [cursor=pointer]:
          - img [ref=e68]
          - text: Calendar View
        - tab "List View" [ref=e73] [cursor=pointer]:
          - img [ref=e74]
          - text: List View
      - generic [ref=e75]: 0 holidays
    - generic [ref=e76]:
      - region "Holiday calendar" [ref=e77]:
        - generic [ref=e78]:
          - button "Previous month" [ref=e79] [cursor=pointer]:
            - img [ref=e80]
          - heading "December 2026" [level=2] [ref=e82]
          - button "Next month" [ref=e83] [cursor=pointer]:
            - img [ref=e84]
        - generic [ref=e86]:
          - generic [ref=e87]: Sun
          - generic [ref=e88]: Mon
          - generic [ref=e89]: Tue
          - generic [ref=e90]: Wed
          - generic [ref=e91]: Thu
          - generic [ref=e92]: Fri
          - generic [ref=e93]: Sat
        - generic [ref=e94]:
          - generic [ref=e96]: "29"
          - generic [ref=e98]: "30"
          - generic [ref=e100]: "1"
          - generic [ref=e102]: "2"
          - generic [ref=e104]: "3"
          - generic [ref=e106]: "4"
          - generic [ref=e108]: "5"
          - generic [ref=e110]: "6"
          - generic [ref=e112]: "7"
          - generic [ref=e114]: "8"
          - generic [ref=e116]: "9"
          - generic [ref=e118]: "10"
          - generic [ref=e120]: "11"
          - generic [ref=e122]: "12"
          - generic [ref=e124]: "13"
          - generic [ref=e126]: "14"
          - generic [ref=e128]: "15"
          - generic [ref=e130]: "16"
          - generic [ref=e132]: "17"
          - generic [ref=e134]: "18"
          - generic [ref=e136]: "19"
          - generic [ref=e138]: "20"
          - generic [ref=e140]: "21"
          - generic [ref=e142]: "22"
          - generic [ref=e144]: "23"
          - generic [ref=e146]: "24"
          - generic [ref=e148]: "25"
          - generic [ref=e150]: "26"
          - generic [ref=e152]: "27"
          - generic [ref=e154]: "28"
          - generic [ref=e156]: "29"
          - generic [ref=e158]: "30"
          - generic [ref=e160]: "31"
          - generic [ref=e162]: "1"
          - generic [ref=e164]: "2"
          - generic [ref=e166]: "3"
          - generic [ref=e168]: "4"
          - generic [ref=e170]: "5"
          - generic [ref=e172]: "6"
          - generic [ref=e174]: "7"
          - generic [ref=e176]: "8"
          - generic [ref=e178]: "9"
        - generic [ref=e179]:
          - generic [ref=e180]: National Holiday
          - generic [ref=e182]: Religious Holiday
          - generic [ref=e184]: School Event
          - generic [ref=e186]: Vacation / School Break
          - generic [ref=e188]: Other
          - generic [ref=e190]: Weekend
          - generic [ref=e192]: Today
      - complementary "Upcoming holidays" [ref=e194]:
        - generic [ref=e195]:
          - heading "Upcoming Holidays" [level=2] [ref=e196]
          - generic [ref=e197]: "0"
        - generic [ref=e198]: No upcoming holidays for this academic year.
```