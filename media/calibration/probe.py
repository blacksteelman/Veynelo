"""Check interpolation parity with a numerical Manim animation; no renderer."""
from pathlib import Path
import json
import manim
from manim import ApplyMethod, ValueTracker, rate_functions

def curve():
    value=ValueTracker(0)
    animation=ApplyMethod(value.set_value,1,rate_func=rate_functions.ease_out_cubic)
    animation.begin()
    try:
        for i in range(101):
            animation.interpolate(i/100)
            yield float(value.get_value())
    finally:
        animation.finish()

if __name__=='__main__':
    out=Path(__file__).resolve().parent/'out'
    out.mkdir(exist_ok=True)
    (out/'manim.json').write_text(json.dumps(dict(version=manim.__version__,samples=list(curve()))))
