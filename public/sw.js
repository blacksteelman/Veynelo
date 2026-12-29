// The build pins every local asset to this worker. This guards against a
// partial copy or a mixed deployment. Trust still comes from HTTPS and the
// original native update channel, not from a checksum in a JavaScript file.
/* generated-shell */
const CACHE = 'voxora-v17.0.41-next.1-22d4c1f4f2f715f0e406';
const FILES_HASH = 'sha256-DnWPrVpCmT0dTQDKr3N2CiMVjxG51OGYH05qUaXp62M=';
const HASHES = [
  "sha256-jgaGcr5ya+AyeweMFLzp5iXxHykLHFwEp7Tr0/Vw8Vg=",
  "sha256-CDgbwjmI/BX9EhnZAlhwMfci2u8NL11Cb4EYKcdlqCc=",
  "sha256-r8UWPD1Kn8SaRpqjcjiIRvAxO9kzBGkEvlYIOzq5ffs=",
  "sha256-ISxX1npxpxBSIAd1R56kLqPw4fUALBTJAPwogvH/qnI=",
  "sha256-704W/oQHQTrGV3281xlKTF52m8UTOE3VCaPb2ri+WLI=",
  "sha256-QVEn/PX2cYZJkvfVByWdW5aYkI8zPOCrXXF7PKJghtA=",
  "sha256-9h9EvcFGP+JHfwefp9TInCwyL6KWhVCBXwjlLzhFFrk=",
  "sha256-XEmf68ECImXzUn+uN+Rfn4kvhqQxE22cfMzgfRQX5ac=",
  "sha256-obSeK4ftV5GqScaiNPNbXRvJHxEG4OJwe4mSUY/A/cQ=",
  "sha256-w1Jd9ltoeA7WeB0htrO/7BYh16cefnUFFn4cEzplMKk=",
  "sha256-XVOEVPFQ+MS11txNCHfpWT6Zil2avTJFib8Rt/YKP5Y=",
  "sha256-x6nnqngdd8zWzwPw1fwGRDPOONhp3qk53pwijbmTz5A=",
  "sha256-eJx8TrWC+7+5kr42WOKC7i6kXwDCHpVO1abu13/kdtE=",
  "sha256-OulsML/svoKeogKpHhbU2LaQk2w03HBhRDJ6YND8dnY=",
  "sha256-F3CxB6J7jrrVQKmr0lYTuC2GuqfqioYuQq/UndDv/vQ=",
  "sha256-dTdi5yYgsDsYdLequlXBl7rGi5BU6jP5IY4/gm6DSas=",
  "sha256-9IF/Zw+WMSQLrsumY0aEAAZW3Y7bY/WZZwUU4TuyDeA=",
  "sha256-9IF/Zw+WMSQLrsumY0aEAAZW3Y7bY/WZZwUU4TuyDeA=",
  "sha256-KCXPsqDhS8zozDVwHJT0ba0NzTv7UANRj11JkR1979I=",
  "sha256-GfH0JF4iFiT1oBiC4r4wF1dUJkhjoOvOXZtTzJ/Pzpg=",
  "sha256-8iW2tu3HYq6Fohmvm/Cr/RZ3euLA5LyvdiELXM/ML0o=",
  "sha256-jtV8tvDtVPxjAzQJMJn3n9GQbcjg3DxXfrtBpERe8Z4=",
  "sha256-V5/w4plhgoTcoyL/vAuC86lDd3wtTtyY3EN7olnyAvU=",
  "sha256-wr1/WBavgoEz7ocgIyErHVn5zUiFyhSWh0rH6SFXuXY=",
  "sha256-IcK7olDpbM/H/IOAaZDp2sPuAEkg3H+A0YRTnweOSKk=",
  "sha256-+PzefkBoZm9siZyVTVa4J5vknsfPz9vVKuKSX7fV+4Y=",
  "sha256-vb5i/N/g0daMC7JefmDxW5ijs7al2ayXjWonAeekkxM=",
  "sha256-Zky770yZEFEbGQVEo3lcAEj/wT5xrQY/aE1RiZLziUU=",
  "sha256-7iDF9z2hr4orDJyJ+f6zS0IvxKZovPzqCyXiFUQTtps=",
  "sha256-aWa9oFwh295IaRcUaI3P6/dGpSDcSS0Xk5CcSy5bp8Q=",
  "sha256-hVPQ98l1+yQP1EOcciCSncqGQjdC00bsXiO+FTlg6Xs=",
  "sha256-HYG8FrsdJKtT08yt53HNIIm4p7OBQPs4PLlC7jzsfY8=",
  "sha256-CwDrcfnilA+7QU0ACzg1QBfk5nwsKEQ1l1mhdFuKkfg=",
  "sha256-7tc0qlgPCYFfG6eHh00o/BFqXtnBNL8AA4vgb1GnJIA=",
  "sha256-bx46+AT7U8+YWnietCJAYt12/y+VrArd1VGij5H+3z0=",
  "sha256-qZ5oZwP3LQyYkM4NrtuHZGukqNAqNMMnddZH3cdWtrk=",
  "sha256-UPiv00o6vH2qMGBflt+umxDG6tKWoTeACexeUK+TyoA=",
  "sha256-z8f3ypUvu4ExSGmnQbHESjYj9jYWkY5NIF/eot+aKkI=",
  "sha256-qA+d8mFs9sBPOH20n1OFMEKc4JyHUgekq9ChC5BgzXg=",
  "sha256-g94iRR6usXuFWqNpjQoCXMpCCczCjDyuFrH0Vpaof5w=",
  "sha256-FTsmVZqf24ynKwr40urVbGlAussSeB9i4yJyEVTqBqs=",
  "sha256-2MfJMhQUaP16efXVMwymOrucrw1FLRIjzXGZ8mly25w=",
  "sha256-LKJg9qSczJA8LQyJpw/fNuDdBem4Em4E6faMB7pewBU=",
  "sha256-797ztzY3uBnQz1fGmXaQfzqnoXGr7NjccoC7eVLOyPM=",
  "sha256-GSOZtwQXnpaXt2Iff8aCBouYmm+da/TBRKD7+ncfDk0=",
  "sha256-yTbu1dJnKGOJblQMG6UDVG22hUYohA8p51gN5Hx2taE=",
  "sha256-4WsdRgg6ZUvXTHR7sFX9Vo6vYorOhRoprADQUteX5dc=",
  "sha256-qvdwNOV9P4kU/G1Fr4bBNdsrPtRPEd2hlxaUtXXKwBo=",
  "sha256-dXccPbpaoy3z2kxK1PDI1g2kShOl034Qga8JTCOpIpo=",
  "sha256-gfn5rXqWJjESvNPmLtDPeIFqH8qIHMmRInHuWKpKlXM=",
  "sha256-EsDTB3RQvvbjA3nzsQP3IoGKDxYWiUEsfGxHA/8N2zE=",
  "sha256-ENpsGG+UK4/sCwacUhE7LYSlsl863nkkyzyjdSRdUc4=",
  "sha256-cUMNOwevbN9pfGU2QqHgRfYmoG1zNXq2Lp29EKqFi6E=",
  "sha256-lreAQeYTYe8RKGIHn80SP2blPTDnps8HRovRApMCuJs=",
  "sha256-sZsz7LzG/DC2tAJ35cI2G+2NNsdKljzRCj1fbbyfLKQ=",
  "sha256-OT1+udxuP/6RiYjidX3Nv2GiWbJPx9BiACw0xam4OXc=",
  "sha256-2DXaz3KKiQrZKouVyGubKLVj+juTzejIrabXOWrwcBE=",
  "sha256-6FGzKqkHIiDDFA5fYa4isHWphgNcKzuq4zwBlD2pTKY=",
  "sha256-Vhc8H+x07wYcNNczf7msA3Nl5fGzZbg5cmZWEzqoaIU=",
  "sha256-c8zFnlIRHOfen2EIeyKYESh+3nNzhOzNEdIsuav/FZM=",
  "sha256-a/SbR9P60NrWPVqP+NxmK//3Zrl1Y6XindeBmmF3IXY=",
  "sha256-IyECsyf+Kf/IjbMsnl0Cy5x1TE7V3p0Ku/68W5arqmM=",
  "sha256-ueMTik2ibC0/YX4ONU1btjqHWwR5K1R/4h5VDAAfZwo=",
  "sha256-kXAunh/YLtmyeE4ICHNiPpguK3kD1OQjJKIoFPlr7/Y=",
  "sha256-FXuFu7c3tFygJW6U8P8T0qr5fgsDChIQ6lxYs2ViMeY=",
  "sha256-0b12WWb4UwCG3bJLKZ6gfUaIwzIEWuKwxxZimY94TRc=",
  "sha256-QSWQRZUzXyScOMRxIvSmBH9D4fcmb08azdxzfpJV9tY=",
  "sha256-cWUnuuuQhZxwtCpiDVIIT/j8m4zNeV2v1W7z4jLWSUY=",
  "sha256-xRd3bxF4jq/B1URAKyzm2xr9TUp28rD2/h2QCc6nTag=",
  "sha256-YE91QRkaglMp3tTEjJwYuJcz4LnFFgDk/1YeeBTBNnU=",
  "sha256-8nthUaFH0S1w5xBEKcbXbIHYwovnyx9ViEO/kUeb630=",
  "sha256-sYyHLdqsUe9CXKxmr1oPhkNkqsYZDQb+jfd3livOz2c=",
  "sha256-XeDAw/HgtgXQgBiy/2hDyL8GjP85XNYupU7/efQSyLg=",
  "sha256-wtaT01BNeOlw9Ju+66apBTgH5HqoMwWs9RbbSGE1Vug=",
  "sha256-PlBKRSBZWQLVyWsjkPt3z74EZSBDqfUza8aioQFhUcQ=",
  "sha256-Kuwf0WYU0CJ9S/pUswxnkeO2n8VRLX966MECn9jTN24=",
  "sha256-B8pHLsbGsYH1Q4kDd1zQuCexpx32QfOKzahaeDDqn2I=",
  "sha256-mVLpfw5xlmgzYnfWjadc5n41MJcQRBtHHUeNG9Mt03M=",
  "sha256-AbOac0GDxn0WNT5NPt33ZXddxSKaRrFN2F4R4AKN/AU=",
  "sha256-+NNrVg1meArxOolbXl3Tc39KYDQAmAnsfR7waizfzq0=",
  "sha256-K4iulujt1joIrYuCju5KLs0ZS1NLffquc/JG7iudX2g=",
  "sha256-uNXUTlHHAAqSGdZcp+P3EZKJdnFJciFL/c7bQOTRN58=",
  "sha256-HQRD+i+Y9p4e6+X45hy/WcFFTHBc2g3LWFVDZSVZRHQ=",
  "sha256-kjFmOfW7U0viIn6u1BTZboffL2cpE2yFXdFRlUy/Tik=",
  "sha256-wC9vLqLncAbcRjp0Deb1D1avkuDrRM0TLhnnCQ5SF7A=",
  "sha256-haBVWQx3NGAA52n0ybOQf5edhSy937W/ycQhwX10fhk=",
  "sha256-YtDiuY+SkJXtC0c1r/YXZ4kZCmLtpIYuI5dlmYaktIU=",
  "sha256-vqBlT23XyL1O7hS8PytSu66PsppYlX6Nu3rP86QilrA=",
  "sha256-92kw8qYrnznJmIxvGm2rv2zu1XVqG/X5mjbih4brw7Y=",
  "sha256-xhExFERRZPwLy7BScUNCvN8FmYmQ0vM97SeObh0vf+Y=",
  "sha256-AzkjbH80YWadv30vHSbt9iac/LUtlq/kqm9AP0xGHoQ=",
  "sha256-bBq/LPHmfUovzyI2gmpZmXPiVBiBsDS2j1TXVscO7+w=",
  "sha256-h+dK/M0gr2FyJWWVM7kcg/b65HIWB/2NwwD006QKH0g=",
  "sha256-efYoR5IZnKN+Yh0BNPhkR4VvXgCPCcsUeDi3/z651oc=",
  "sha256-kTruCTWEFeWfwdS2mp77+q3cKZ6Zsyt8UbaBkZA8jYE=",
  "sha256-7OB8IQXeMYtVNiMPB3oG9Fu7uIFVgFSecUibPq1oCM4=",
  "sha256-0/yGKjWXBCueUCrSEDKecG0ZNNG1PjNIaNWU1FLNZyA=",
  "sha256-dfbzw7e0uRCqywTMFjwc/NVQQ7S0G4jvTV3DlGvVnio=",
  "sha256-mj6riLXU3L+n+ncf+hUGJXcX+zKa7WDSnPI5F3r8RX0=",
  "sha256-vXu1Nk7r/exWxwrKBFxomNcT0ykI7iPAZ5VZ+QQ1ghU=",
  "sha256-vWUKlRIh3IwLjbwJuBgBUrqmWzqsLxBI/09sy5gaqiE=",
  "sha256-z6zDF7AR29yedOm6Q2sJyU7hGyaoW4HcCmOK4CGttdY=",
  "sha256-0R3wlqyBlLGSzed7B426MeyBNXGkSGWzfhCbnVvTE+0=",
  "sha256-yNzJDaEOpJJYCG6DqOsUZYVl2w0COvb9t9FGvJbeVZs=",
  "sha256-j9ntyaXOtojkmiddlzjV8iiqF19JgvyKCOHbmM4ZK5o=",
  "sha256-uwvUqEg1gXDuJ5TM3eT8aOkE6fxYPs0xWGZGKz7mW1I=",
  "sha256-Qs1Q+0zkFbjm7UOQ5hvV1m4yZLWaDOMfSJDXykNR/KM=",
  "sha256-Ml2QBW1AUi28AAf1XIstR6QskjxB7EhVOuIXG0bvz5M=",
  "sha256-sTrGvOFfe27gcxgC83Uvnt9AoqBFgP83S1Tf2SgClLk=",
  "sha256-JUOGf+byiU+nhhf9SGD2OdSI388mVdN4sgiYwlXTeog=",
  "sha256-84wIMIQ59uPPc4DtsG7WqA6PEcXlAjaja0qTIt4A8Bc=",
  "sha256-9Bi3iOjablcNblQikiYYCsmC+z00YkplFWMRJCKkayk=",
  "sha256-izqyvps09MCQXdGXCjTLfsrRFqeGmSixSafGNog4Cdk=",
  "sha256-WhqEw4yldsZuHWgZuuvh7dTRGKcTGmlR/se8ntH9QOc=",
  "sha256-kwTlHdYLG4KQfEriwgOZgwGdwSk4/H8548yc1yv7Bgc=",
  "sha256-bjtNP8elX0DOnWmq+6NWWCsZv0U58Uenyj3AToPtmQA=",
  "sha256-VtPIk3m07SfsV0pgFPLEk906xmtBXA4VkHxU7Xhd6iY=",
  "sha256-RZDJdJ3RrPQDm6namwDVT7G8TK2sJ9auaOAcUL3R/hk=",
  "sha256-YVWh6LNvl2U4srTtg8gPfAw+hRY2jGxaEAZYKTICGMw=",
  "sha256-e/l4novqC+wrC1ebxoaKK7jQv1vds/ANCfuIYxn/+O8=",
  "sha256-iAl7tnzmKkuZICUhm5EXGZ1QqRIuIT2ypBW5QD5OkpA=",
  "sha256-mHvSTLrqQ4e99GCKK2kBDFw4g+KCNsSNT6E5P0CjmfM=",
  "sha256-hEN6tUWqWDJmOuZKGApE6BJtmGNImcLXsN66Gs2SsXw=",
  "sha256-9EPs/tHHVzo7w7PovuJGI937SiPHUZexiqWv9ZTp5zA=",
  "sha256-WRGjwSqXJxHZjt9bPG3Qgk0Bs3a+RP85nf5EJdZh16s=",
  "sha256-uJzJSclMtAKPKGf1hlKNfhpoh/9qWL+U2vHSU+TLCVE=",
  "sha256-/VTmr5nTEHzt5lfBVG7VQ67x2Jc4ncJbS2+xDVww9Ss=",
  "sha256-0CqixLetHCEAZqJdInIYBeQE+MnGpDvD8YkXhEUTaHU=",
  "sha256-5hQcX8HSVIiKJpgadADqa5TQCXeay6uWJSVzGxDza9c=",
  "sha256-wai0P+WWtQYckwbWnUYXZG2JgWCTT5KezNeV6y4+GeM=",
  "sha256-ywOaWWnpBjMBvwCFrBLCVKB1sSpuBfP9Xgu6xiMReyw=",
  "sha256-+RdhLobRjy/3/qQ5+jtw9HwH76SmuVbY1fLumstbG7A=",
  "sha256-fGDkTcYQIdohME9c50W/K2LHaJPrpKJv2YYsfCzeqZw=",
  "sha256-5hfcr8b27+c2c04Yn0xSEsDHV2dUeTYeMJjD0vTx1B0=",
  "sha256-DJJBCSf/uxbDjSL8uQ19Gydhd70XBHM3fA1KEPtU13I=",
  "sha256-z909RODeyGU8UroCNdaDAH5YdQnELzADMlusB8WSghQ=",
  "sha256-YfUHYwHPQpvHNxxgdybq0YLDn1/sSH4l51jCEn2TLEM=",
  "sha256-rqqL5ySpV3HLIx4ZZg8qmQyIgDu5lWR7qF6D5zqaPvQ=",
  "sha256-LejAmqrEEB6qmZUaqm1FrMw8+i0C4DPGQBtvyHXioQ8=",
  "sha256-osw7pfrzbA9+fWF0SId6fHFjFzxmdv9Ju/gMCMZPHWk=",
  "sha256-l6FkdJ0jZEJPJjITA+Ot2xyO89IjGavBBnzwhvliQXI=",
  "sha256-MAp2eR3SxkGj0RU8SCN3xcb52qvScc1JgzK42GmSTfU=",
  "sha256-oj1k80kzxJlu9UzQXBfj5237dviaNqUMxF7NfFqB2qk=",
  "sha256-H9GgQeLkXkQe1piJ8L3gmkQkEQ5PyMad69ciuqHQsoM=",
  "sha256-VV+S2qsmFLRzII2xxEzSs1LDatIL0VPfbgA+ZycXSlg=",
  "sha256-epf/P6TAGi6qUjigcQ0WaZn27dANB4OUHZ8x9bAhyeg=",
  "sha256-9a19uiwrzQOCR0XIHW0D0Y2GkXfX4ECcukKG2xYhEfo=",
  "sha256-0x8Kbu45TZeXua3yoKu3eqkhjnkkhIsvBHevzA7iCGw=",
  "sha256-TxhK3+CKvXMMstz1AgEcUk+kZVOAnzzzxUvPLLRB1q0=",
  "sha256-T/bIpY/WPD+ETDz6QrX6S0KJuTSADCewx/l2qdNMgMU=",
  "sha256-uoL/JzpmgrVNv/1hNsLPWZfvVAKF9Kly4ybU1Xk6d9o=",
  "sha256-pR+dij8M/n01uBZfHzBfMZZVGnW0vntRTGeNYDaCZkg=",
  "sha256-oTDOA9b5kiPsSLc2ghVW3Pnj82Vbi1NhZjoHwFAvKHM=",
  "sha256-DqGUTKyR0qzlOVormuRxeFKab5dDHdJUQhmePZgN7Qc=",
  "sha256-43lIzERvsmIKR3x4nYUq/cUezxSWu89ErW/gIAfzo2M=",
  "sha256-aGAuWh0fkbi60dTGFPRImrDqFYK6XHzQmJsA3wdjuXo=",
  "sha256-cEdhpQ/7Ie8AnBUNDFq44I9hcDtAEmda3M9k+gd95FI=",
  "sha256-82inIuHjEk2su+A4czbWlAv8Ws1OHphVOalWJwBkbk4=",
  "sha256-G7CjRt6+I3KPCl2PmI94ap3ajnZdClBKpP0vY1qam9c=",
  "sha256-rdsUkdy+/NHGzeact9YUYoZuKTmglBYIsRFMOyHFD/s=",
  "sha256-oJw7HZFYSP23OaRXKTzXQPP6tKQUDoyoaxa94ODFs94=",
  "sha256-ZEkE1EnD5hjqlFWyNE6YH+WFoEiFBUFklMNqTvGFHrw=",
  "sha256-EjoKI+PXCGePVRra31HwMxcGN3RrtThA+xIIqF5JJ1o=",
  "sha256-U8Z+JSIBusV8rNUNWSXI9c6S7lDF16Kpp1Q5jz/d3mg=",
  "sha256-aAPVLuKbdgWwY79DVcp3nx8ORqfKkd0/A7scD1UZcDU=",
  "sha256-NwbCLijTgoWKdhd3s1Rxo942SwUf/b1oYLsEB3HTX2A=",
  "sha256-xJ9/8EMf1ks4lpVyOBEeyACiEf3dLfBH5mvAnrYhAwo=",
  "sha256-tH47qXuqeja2gsUmIO40VLYOjwJmgEIm6Bj+fGwDwOc=",
  "sha256-UHsJrNqb4RLWwgaTQjxAbVupAovdXrOQX+21fJgqjcA=",
  "sha256-5kGEt/GfsV6zkFQr8sWIjZXDKw97WNHEB/CR1DfvnkI=",
  "sha256-6cGEZ6/lww1hcbZ5AV12DM6AI1PyVWbYzY+CX1yli34=",
  "sha256-Zz1FzrdOdE2j24NHt2Uiz44Vjjdk79/tezWBihwNcdQ=",
  "sha256-W3RzEwoCJF3Xz+2oJ/ySGFg/tgf/Xh6tZ9HuoKDH+jg=",
  "sha256-MplwBlZjVME7epQ0UtDOaRU9unC1CBUCpbIKAyV18tE=",
  "sha256-n5Icm40xj44PJIFFnSbQwaw9cy04gh5QUpatODSfkAc=",
  "sha256-15Tpvy2OAv7abAM1ABvgEjbx4wMPlrnPmpjVtyf/Q3s=",
  "sha256-Xd6O3MsV/JofO586wyZvH2kL8xnLMxAX3mX8d6XxjdY=",
  "sha256-z+m2pyIez97mMRkhqBmOZTbyekex5Mg8zGxAMoHRoYI=",
  "sha256-NotoKy4Zp76vKRnxeBIL02td/zSKhhBOatuCXvKtjHU=",
  "sha256-Zb3mED1cpoEBBWlKivGSgtgbpS99L31AbYPZm7EF2zI=",
  "sha256-FXyjTE+vaSWrXu3wl4gCWpYYNvBPNOet+2BeVWlZf3Y=",
  "sha256-AY7uYHdpChNQh2jDgQLmFwKxyAByO4orftuTlBXbq7g=",
  "sha256-kSJppr10LqJ33pk8HxEVAmH9C+lscn/yo3dR0wTe1SI=",
  "sha256-hCeX59QSostOKzsgCZ252x6t+0zUbKmCYMUIRHRgilY=",
  "sha256-9dfqbcduKIYciendrGOFqYsQNnr+wE2xxhgzDdp5FA8=",
  "sha256-o5uEhn7Mkg1ZlyG+appj2xETHIWJSoQJb8mn6VfVaiA=",
  "sha256-oOFkR3B2TNWgP09pECXV5ZnGKAG3aDa7V+QhWFwsJeM=",
  "sha256-rFYdzUORMx0doYzAxdSGGF3N3r5bbzcQ0OOzpheATwk=",
  "sha256-B8lmH4hr1gK1cXnV6UBS9uKi2OkL/chFghdqaJ2oYUI=",
  "sha256-vN0xNYvIfR6OMLRBS19iBJnROtoXqwBofdKZiwP1JlA=",
  "sha256-mCnZz6C7Gbv4pVVO4J+BOQHXoYyfYsr7vbuvWNwllmo=",
  "sha256-mS6YTfR4TiovheW+qRLljVey+Ln7LVWgCR4GPHDaIE8=",
  "sha256-g3ePhWEMyzwM6Iflxkj71F7gZuq/DXxrFyAczJaCNlY=",
  "sha256-7tFNPTjx17HHccTKJgIomUQdg9muXq6yLkMX5ox+mF8=",
  "sha256-IJvQHyFny5MEqcmmPcKi2k3LbD6LGpXBoHOs1bb6LWE=",
  "sha256-GZRYe3B9tDLWN2Rpuf9EmZPNpFaAipJxgc+bLtj2Sb4=",
  "sha256-PUGx4iLKouFfHWfpW762MFaRZKBoaL3lfzaE7aBaZME=",
  "sha256-RNahXeGpQPSs+Ubp3Y0kRQzVC4V45bmAGn8mUyWBW/s=",
  "sha256-7zDm+4pwvHiwMiu8YTJEd3NDnqJGhj04jisELkuMId4=",
  "sha256-TZF7njurKqZ1nf0TH9Ui14AMPjmKPp+SDjHIoHsUAjM=",
  "sha256-c8AfEjxYQcX8mLoDBlo4x8xzsMvHLhArY5MIWmNXups=",
  "sha256-wGYECBNcfkjx7YNHrUj8xERa47jO6ydmWaDpuFm2Yrk=",
  "sha256-ZzCMXRVCbF8F5qbPZcWvqKxl0lER45so/7BXDqxpDVY=",
  "sha256-3kaBKO8+01kSObfBYfPiXk3yDyBKelTZPTJLH5H0eXs=",
  "sha256-13K2Vcm0y037wDjxMVKgjEyhAQ5qTLa3xCp0o+GNoc8=",
  "sha256-Q9kT0JsMQBOqMgt+wvREY14B+Ts2SBIrbXA0O5qlGaY=",
  "sha256-7sPUsPXp0Rl/JR1ojhCiVzMoabHXG1lPkGWCRZyDWLg=",
  "sha256-rR5D0950cl3Zi3PURxwJXyXorZyh7a1P/a0vnhdwuVQ=",
  "sha256-cgoBwQkjQUTyOsqeElU6l6zyrRZ1KmSWeDR/dk42rqc=",
  "sha256-o4BF71hIw5zaWvzm6sCmNdwnUPq2y4S4+QxUHy8s/wU=",
  "sha256-LwiCxe/pYpmtXWD0KMigfRJL1KG1FAiets3LhYgSDhY=",
  "sha256-gtbPmeRo42vv47UFgoJ3A+kfPowGIdbWTE6x7rzwxw8=",
  "sha256-LjpLatbNTkgYZCUeid9uiyLX8ak3YVatCxGoVB20bcE=",
  "sha256-Vi7uY0lHgtL87bl3lVROMevs/VD86G+Id0SwOaxORuE=",
  "sha256-bllbrCc9R2yPOB6Bj4IgaJUneelk7L4dmikOFdWfAI8=",
  "sha256-bulTVab+3a2m8P43cWtjfjvU+THwhKRBpwXxFPq8un4=",
  "sha256-9NP6tQ5QDH37RArt1hepEvfy9HCkAA4r4IJdQe+3FYs=",
  "sha256-6DTCRF+eYzZQEffDh8EvMvoO47oiF4kagyvvvB3zqMA=",
  "sha256-u21FseL4Q8KY5y+1rsOzZx10dJ+gWRVV71eFiEInyF4=",
  "sha256-4mTNMDl7WfFmG0El0YVgZYCURI+kWL04DiRCi5PObh4=",
  "sha256-TEWB6VogTNwj88jZNLBUmjs2LfHTUlcFi7NOst2pd0c=",
  "sha256-ssOswTtnOr4uJIOW8hOoaOumM75v2NgTbgdK03nohho=",
  "sha256-00TViATz+S68zqGg0jPoXSuv39l0nU9Z/NlxVf+9wo0=",
  "sha256-cH7XokMRkMu69YPSHe2hunPCFrxgGWvZMLZhjIy38eA=",
  "sha256-/yKXdHc9Eq2Li0zJd9/e99URKZldXZtdvDMGN0XpFtQ=",
  "sha256-xtCk93A9qLxNlLO0gbzmn993+oTkpsOjStPVJ1G1Ei8=",
  "sha256-rZCcha4Iks9PSV7okE/8q9PGf4oqrtE75QZmysKwas0=",
  "sha256-P3Vx/nqcXhKgB2vuC/BcVA0dIIgRzxdeKES4RpwltcM=",
  "sha256-lBRyd0qhORSOxrHuSW8apUOPr+yqf4x5JuHKNzKr3VY=",
  "sha256-3nW8EeD1QG4EmeZNCK73EBoyxReTmaBebf4oQbODv+Y=",
  "sha256-lg0SVGbYi2rfDWOJOt5+qdRi8CFGE/wu//iYa7SqrdM=",
  "sha256-MJl0mOPAdCrMkeTzODQG3uxbX5YKDeHqfrDBp0KPgLw=",
  "sha256-hb3ivEXjewnDAE+jl7MiCw6SLzTHfjWhAOKhz+lXOv0=",
  "sha256-auF0kP7nuDUeqQIVc0B02D49ZYfcwVHOIxzxdR5+kvo=",
  "sha256-/b+hxdX38YtXE71Y1QOHoAgTPKXoRgZ1eJgiizUhov8=",
  "sha256-Zka4q1KTCpZ9AewZFYGFWZtFc9CwBQfn2iHfieuvrVM=",
  "sha256-JO7+illrbIpMmbeUK5oJRRDfJAeXJ4YY+VNPyoGVOew=",
  "sha256-zL1XdnJVFSpN7z1avFdxkVi9KUdIqdoazBsGQIPRV18=",
  "sha256-7jW2dxhU1E3tJvIGFtl3ewrt/m93ZK9dGKYh4Tb6B38=",
  "sha256-7DDxomnQ+tvd8cjhcCAKx76KSTlnUYp5hNFHEgpiAiY=",
  "sha256-dd6zSZ1a9iN1Y2Ka+QGRF3XE1qYRD8MVEy1WI5udBRU=",
  "sha256-C1j7n8TC5fG3H9Cnac/MWAmRsKGfcxKTpD3cD1q0taM=",
  "sha256-YlRp43BmH/0QjRuVSXwlJV+bVXSRU2H8dRbvm24c8ek=",
  "sha256-YlRp43BmH/0QjRuVSXwlJV+bVXSRU2H8dRbvm24c8ek=",
  "sha256-Xi6LmoL7w4DAY3kNnPnaEyF7a2LxTfyI5bQ2hKySmaE=",
  "sha256-vaRjR4vJFb1qglOUZf72EhNe2P1yVqD9pMdPnDrfgqc=",
  "sha256-DOChF1z6CIxiXv/XHvlMDMlza8IY2S8NB2GJQEg8xak=",
  "sha256-Fyz6gQXHg6x4l6lI0T6/BaVBnvIJHNbTVfKyRWx6Nnc=",
  "sha256-+wAnp4rbJWcprjBPG+e3/mzU+BMQL50YfbwC6nyjzqE=",
  "sha256-/8+6EJsoyNdaKp4vgQ7BFvN4oR/is39kglgg2+gz8RM=",
  "sha256-7QltEAUa1Vo6L1TB5kkqpPn0dCpmN3iZZVuF2mjxe20=",
  "sha256-AmMz+CI7e1OrgZPVdm37+3W/kVAqGpbZatOQQ+992cY=",
  "sha256-FGXrLwzLXdI701O1oxbRQQt6mWQIWh4o2ehrIjoqOn0=",
  "sha256-Wu4E6YrxVdjwRnpxvlGobCMJOvpFmy1yregRkYs9GCM=",
  "sha256-AiwRSkE6QgJCK0HvGCsSYaKLHNxadglDglCGPBYEqBI=",
  "sha256-4CAoSd1mp2OZRijaJ7gdDFP9SGpEdUbsMy/nuTlbClg=",
  "sha256-nwTxRCm7ap9BXHpN2QKpGNfoGk91JsQVSW/bBjlU47g=",
  "sha256-uy1t3r+Hpr+bAjBNzxFLXyEhvirOTME384KoKozYNR8=",
  "sha256-TXhnrk0KbTlhTLCovgHEvCobTkEWEffDbGJ2rlkW/n4=",
  "sha256-26lLzp8F0z99USdFWW5fIupYpXP5JmgnAoNV8CIZe+0=",
  "sha256-mLKFxEkXGZzcRTg1npvQ34p7UDCRRzHhmoqHfdldGk0=",
  "sha256-7Z7Ob6N4vsFtiHgK8CGjDsrlUJuqoteeE1t1B0n09cA=",
  "sha256-Q4Wxt2QfWHZSPTC/MTp5vpnj0MgGdVAJiKYD+0nZtHM=",
  "sha256-b9VFkYv5XWR19P/d0krDBw6I53TqHbrWiEW/8IdYAC8=",
  "sha256-kbPEfIg9QQVbj6HMFIjm6Ys0aKYwfNV0eLbFUXjZvP4=",
  "sha256-FbkPRdLHyG5hu9o0Ii2WcGXmtFkX4QcqAgWbDEM/3FM=",
  "sha256-Uh4dsjyZaQgzqqStTowFqRHwJQbspFEwYSh8r+7kOXA=",
  "sha256-mIX8qKPGbZr5PlgnkTExtS23MXxHW89EyGlDB1eUDgQ=",
  "sha256-NDtwxhdSRsfJ/3Lc0j+ger10MoDzk4ag/pz09PZ+5zU=",
  "sha256-Hvf3tGgYlkTdIG350oJYY4bkicMH5HZB2Ji1SAr+aTI=",
  "sha256-5gheTtdQaU5INNOkm705XSNNgptgrHwMq2J4zt65Cts=",
  "sha256-0wK/HSNZsAE+ntnPTp24jBlDwnk5PA9Ih7Nf5ed73Ww=",
  "sha256-iv8oZwe/QBe3Og4TOt71HBR9Pj8znAlAHO8ltU2QvMA=",
  "sha256-wnoBhfFCyU84lCnCLLdjLZAP0I65JZ91Vm84iLXVNVE=",
  "sha256-PZrP52qI06I1x3eVPZCpssrQEQb8yAr0555/W0iVwMw=",
  "sha256-wTr+U8YpRwObc37G9sFQvKRHd06psFflcH4TJZyXmTI=",
  "sha256-pCZM/LCAfQ4iP/lRdDIc5OW+vJVYpygfxXID0Im/NLY=",
  "sha256-W0/tHaqQcIqpxu4RkKvKncIhZKHB3vACA4bka2EDjPs=",
  "sha256-WrU03GNbzApmMcPQnmlqT2QPL1oJ1mPH8vIVFKO6X9E=",
  "sha256-jviLktTALrop2MvV9qU7VabLgGKCiVM7pWeaTPikOjg=",
  "sha256-buhUzQ3DMT74AWWclvJuALLDKJIIISeH1GdWa5itvEM=",
  "sha256-51jsIn2IlNkv7UVqbKSBvPWn9b0dTwbleCPyH3pK1Eg=",
  "sha256-/Fi3BjG/XEQiPGvA7W49JMHXI+cXr9bQuOQkDXrA/eo=",
  "sha256-HJb9SwtRcXuqAezrMY0Mx3EFgQNAAt6KleAooxBBjy0=",
  "sha256-4jhvrHW/hVanA4HQn1BmxENvLEEMHu5LKttxRNbMSzo=",
  "sha256-i2Ciq4j9ri0an5QCSdDrBy8ouo55b3MENHtOB4OciFM=",
  "sha256-ezZupxBQsbL/5a/yW9I4A2ZQI7JPTzESfw/tcouYcwI=",
  "sha256-8bac4wtNp1eXvO8FL+GfK/13BH6tpBn5gx/6tV2aLYQ=",
  "sha256-hcdMD+jzWjSCgrwbLAmaoeKaDr9FPJ3xxbpo6n1tQ/U=",
  "sha256-dwCBXBDN3ed+cXvJGG8/mw+mQDTHZiLvxfiVRZ0sMF4=",
  "sha256-qT8wQG8ZVPZi0mkS/uWix5RK/BG0jOQFj80teEDsTTw=",
  "sha256-gckg2a6Pjs2BtX7xoEmD5a7PSfabE9+dxmHwULgcLgc=",
  "sha256-mby+oaWpEQkmc9mUE2hHnpcoQGT/lXOdQmcpQR74GDk=",
  "sha256-e/dxpHssipFaiJDcGnjKU53ccVa5pAUJdz601+oo1gU=",
  "sha256-oSMjmz8BDOKEct/IbqaXWZPECWxlXcGaGkNTmRh6Wig=",
  "sha256-9gJ4//p9E+CtQ6YJAfAQE6xAaMxNKQW5zwZFcXP1gts=",
  "sha256-9ECZux6DDhQlYqOpvNd2aESgCKLlqhCGgdUiQZ7g5oY=",
  "sha256-0TO7RXhKlGkf0elbOmNow6ytG/ELEXNg7FZEAPgdg9M=",
  "sha256-JSVRfl4SiKRBGd563KroP4FaTFXsKEaELZ/vX3R+sBI=",
  "sha256-bcxQlUXm6EurteCN5SmZoRvFJbwa+Ripes/Iml+cwN0=",
  "sha256-CPLybodmMXGYtNOcXlQ6ruMUC6vhoq+dlA8gaPVdu0k=",
  "sha256-zydy8ZbR9MBP1ayBKmwAPa83cZjghKbapt2fbikDeqM=",
  "sha256-Cbl8XExLHVL9JtW5dG0pdRjynxvrT8CqoJr5uB56JUg=",
  "sha256-l5uJVvYzZJt+IuDnUwWOIX39AAC2/QZdKfqua9/deJY=",
  "sha256-EdnbvOkt/LVkMV+rpzPePpiSBl12YLG5j3KPZqh9/Ek=",
  "sha256-EYnD0QyrNhrx2kSkaOVJQfrU5Pi9z4+u7K9HFti3/ek=",
  "sha256-18wRF8aLdm/D4gzNT3R1Tk9sEEICY1geeF/p7KQxWNw="
];
/* end-shell */
const documentShell = '/index.html';
const layoutEntry = '/layout.js?v=17.0.41';
const options = {cache:'reload',mode:'same-origin',credentials:'omit',redirect:'error'};
// Treat the previous cache as untrusted. Only known non-executable
// assets can cross releases. Validate type, bounded decoded bytes and
// THIS worker's exact SRI before copying anything. Never use the cache
// to supply HTML, JS, CSS, JSON, WASM, an API response or an installer.
const slotPattern=/^\/vnext-[0-9a-f]{20}(?=\/)/;
const splitLayout=slotPattern.test(layoutEntry);
function mediaPath(url) {
  if(url.origin!==self.location.origin||url.search||url.hash||url.username||url.password)return '';
  return splitLayout?url.pathname.replace(slotPattern,''):url.pathname;
}
function mediaType(path) {
  if(/^\/next\/[a-z0-9-]+\.webp$/.test(path))return 'image/webp';
  if(/^\/vendor\/fonts\/[a-zA-Z0-9_-]+\.woff2$/.test(path))return 'font/woff2';
  if(splitLayout) {
    if(/^\/vendor\/fluent\/once\/[a-z0-9_]+\.webp$/.test(path))return 'image/webp';
    if(path==='/vendor/emoji/TwemojiCountryFlags.woff2')return 'font/woff2';
    if(/^\/sounds\/[a-z-]+\.og[ga]$/.test(path))return 'audio/ogg';
    if(/^\/icon-(192|512)\.png$/.test(path))return 'image/png';
  }
  return '';
}
async function mediaSource(installed,previous) {
  if(!splitLayout)return previous?{name:previous}:null;
  const stock='voxora-v17.0.41-1';
  const name=previous||(installed.includes(stock)?stock:null);
  if(!name || !self.crypto?.subtle)return null;
  try {
    const keys=await (await caches.open(name)).keys();
    if(keys.length>600)return null;
    const addresses=new Map();
    // A change of immutable directory changes the URL even for identical
    // media. Resolve by a restricted relative path only, never by basename.
    for(const req of keys){
      const path=mediaPath(new URL(req.url));
      if(req.method==='GET' && mediaType(path))addresses.set(path,addresses.has(path)?null:req.url);
    }
    return {name,addresses};
  } catch {return null;}
}
// The original .41 server sends WOFF2 and Ogg as gzip streams without
// Content-Length. Bound the decoded bytes even if a proxy supplies a much
// smaller compressed length.
async function readMediaBody(response,limit) {
  const buffer=new Uint8Array(limit);
  const reader=response.clone().body.getReader();
  let used=0;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done)return used?buffer.subarray(0,used):null;
      if(value.byteLength>buffer.length-used) {
        // Cancel both branches of the tee, neither feeds a cache write.
        void reader.cancel().catch(()=>{});
        void response.body.cancel().catch(()=>{});
        return null;
      }
      buffer.set(value,used);
      used+=value.byteLength;
    }
  } finally { reader.releaseLock(); }
}
async function reuseMedia(source,cache,request) {
  const path=mediaPath(new URL(request.url));
  const mime=source&&mediaType(path);
  if(!mime||!request.integrity||!self.crypto?.subtle)return false;
  try {
    const url=source.addresses?source.addresses.get(path):request.url;
    if(!url)return false;
    const lookup=url===request.url?request:new Request(url,options);
    const old=await caches.match(lookup,{cacheName:source.name});
    // A previously verified copy can still carry the earlier Response.url
    // after more than one revision. Its origin and exact path must agree.
    if(old?.status!==200||old.type!=='basic'||old.redirected||
       (old.url!==url&&(!splitLayout||mediaPath(new URL(old.url))!==path))||
       old.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!==mime||
       old.headers.has('content-range')||/no-store|private/i.test(old.headers.get('cache-control')||''))return false;
    const encoding=old.headers.get('content-encoding');
    const size=Number(old.headers.get('content-length'));
    let data;
    if(encoding===null){
      if(!Number.isSafeInteger(size)||size<=0||size>2*1024*1024)return false;
      data=await readMediaBody(old,size);
      if(data?.byteLength!==size)return false;
    }else if((mime==='font/woff2'||mime==='audio/ogg')&&encoding==='gzip'){
      data=await readMediaBody(old,mime==='font/woff2'?128*1024:192*1024);
      if(!data)return false;
    }else return false;
    const bytes=new Uint8Array(await self.crypto.subtle.digest('SHA-256',data));
    if('sha256-'+btoa(String.fromCharCode(...bytes))!==request.integrity)return false;
    await cache.put(request,old);
    return true;
  } catch { return false; }
}
async function installBatch(cache,source,requests) {
  if(!source)return cache.addAll(requests);
  const needed=[];
  // Limit memory while copying large responses. Never schedule a parallel
  // second download for an asset we are still verifying.
  for(let i=0;i<requests.length;i+=2) {
    const pair=requests.slice(i,i+2);
    const used=await Promise.all(pair.map(req=>reuseMedia(source,cache,req)));
    pair.forEach((req,n)=>{if(!used[n])needed.push(req);});
  }
  if(needed.length)await cache.addAll(needed);
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const installed=await caches.keys();
    const upgraded=installed.some(name=>name!==CACHE&&/^voxora-v17\.\d+\.\d+-next\./.test(name));
    const previous=installed.filter(key=>key!==CACHE&&/^voxora-v17\.0\.41-next\.\d+-[a-f0-9]{20}$/.test(key)).at(-1);
    const source=await mediaSource(installed,previous);
    const cache = await caches.open(CACHE);
    try {
      const result = await fetch('/assets-v17.json',{...options,integrity:FILES_HASH});
      if (!result.ok) throw Error('Не удалось получить список файлов');
      const files = await result.json();
      if (!Array.isArray(files)||!files.length||files.length!==HASHES.length)
        throw Error('Неполный список ресурсов');
      for (let i=0; i<files.length; i+=10) {
        const batch = files.slice(i,i+10).map((file,n)=>{
          const url=new URL(file,self.location.origin);
          if (url.origin!==location.origin || /^\/(api|updates|i)(\/|$)/.test(url.pathname))
            throw Error('Запрещённый адрес ресурса');
          return new Request(url,{...options,integrity:HASHES[i+n]});
        });
        await installBatch(cache,source,batch);
      }
      const shell=await cache.match(documentShell);
      if (!shell || !(await shell.text()).includes(layoutEntry))throw Error('Неверная версия интерфейса');
      // Stock .41 has no voting protocol. Its own controllerchange handler
      // defers reload on calls. Between Next releases, never replace the
      // old offline graph while an open client needs it.
      if(!upgraded||!self.registration.active)await self.skipWaiting();
    } catch(error) {
      if(!installed.includes(CACHE))await caches.delete(CACHE);
      throw error;
    }
  })());
});
function appWindow(client){
  const {origin,pathname}=new URL(client.url);
  return origin===self.location.origin && (pathname==='/'||pathname==='/index.html'||pathname.startsWith('/room/'));
}
function idleVote(client){
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel();
    const timer=setTimeout(()=>finish(false),1800);
    const finish=ok=>{clearTimeout(timer);port1.close();resolve(ok);};
    port1.onmessage=event=>finish(event.data===true);
    try{client.postMessage({type:'veynelo:idle-vote'},[port2]);}
    catch{finish(false);}
  });
}
let collecting=null;
async function promoteIdle(){
  if(!self.registration.waiting)return;
  const open=async()=>(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(appWindow);
  const current=await open();
  if(!(await Promise.all(current.map(idleVote))).every(Boolean))return;
  // Don't promote on the strength of votes from a stale list of windows.
  const ids=new Set(current.map(c=>c.id));
  if((await open()).some(c=>!ids.has(c.id)))return;
  await self.skipWaiting();
}
self.addEventListener('message',event=>{
  if(event.source?.type!=='window'||!appWindow(event.source))return;
  if(event.data?.type==='veynelo:current-slot'){
    const port=event.ports?.[0];
    if(port){
      // Derived from this worker's build, never from the requesting document.
      try{port.postMessage(splitLayout?layoutEntry.split('/')[1]:'');}
      finally{port.close();}
    }
    return;
  }
  if(event.data?.type!=='veynelo:request-promotion')return;
  collecting??=promoteIdle().finally(()=>collecting=null);
  event.waitUntil(collecting);
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()){
      if (/^voxora-v17\.\d+\.\d+[-.]/.test(key) && key!==CACHE)await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET' || url.origin!==location.origin ||
    /^\/(api|updates|i)(\/|$)/.test(url.pathname)||req.headers.has('range'))return;
  const navigation=req.mode==='navigate';
  if(navigation && url.pathname!=='/' && !url.pathname.startsWith('/room/'))return;
  // Do not mix a document from the network with an older module graph.
  // A new worker owns the document only after all assets have been verified.
  event.respondWith((async()=>{
    try {
      const cached=await caches.match(navigation?documentShell:req,{cacheName:CACHE});
      if(cached)return cached;
    } catch { /* e.g. OS dropped a cache under storage pressure */ }
    return fetch(req);
  })());
});
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch {}
  event.waitUntil(self.registration.showNotification(data.title || 'VEYNELO', {
    body: data.body || '', tag: data.tag || 'veynelo', icon: '/icon-192.png', data: {url: data.url || '/'}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  let url;
  try { url = new URL(event.notification.data?.url || '/', location.origin); } catch { return; }
  if (url.origin !== location.origin) return;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({type:'window',includeUncontrolled:true});
    const app = windows.find(client => {
      const path = new URL(client.url).pathname;
      return path === '/' || path.startsWith('/room/');
    });
    if (!app) return clients.openWindow(url.href);
    app.postMessage({type:'voxora-open',url:url.href});
    return app.focus();
  })());
});
