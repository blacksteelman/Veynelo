"""Produce an isolated, interactive local test application from the fixed baseline.

Run from a Git checkout. Serve with the disposable 17.0.41 fixture, never
with a public endpoint. There is no variant switcher in the production bundle.
"""
from pathlib import Path
import shutil
import subprocess
import tarfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = '424b39682c18757ec1915fb4088ef0e4de895fcf'


def prepare(dest, *, update=False):
    dest = Path(dest).resolve()
    app = dest / 'public'
    marker = dest / 'concept-baseline'
    if not update:
        dest.mkdir(parents=True, exist_ok=True)
        if any(dest.iterdir()):
            raise FileExistsError('Choose a new empty test folder')
        with subprocess.Popen(['git','archive',BASE,'public'],stdout=subprocess.PIPE,cwd=ROOT) as proc:
            with tarfile.open(fileobj=proc.stdout,mode='r|') as archive:
                archive.extractall(path=dest,filter='data')
            if proc.wait():
                raise RuntimeError('Original Git checkpoint required')
        marker.write_text(BASE)
        path=app/'index.html'
        html=path.read_text()
        html=html.replace('</head>','  <script type="module" src="/next/concepts.js"></script>\n</head>')
        html=html.replace('<link rel="stylesheet" href="/next/fonts.css">','<link rel="stylesheet" href="/next/concepts.css">\n  <link rel="stylesheet" href="/next/fonts.css">')
        path.write_text(html)
    if not marker.is_file() or marker.read_text()!=BASE or dest==ROOT or app.samefile(ROOT/'public'):
        raise RuntimeError('Refusing to overlay the project')
    for file in ('concepts.css','concepts.js','dials.js','dials.css','grooves-day.webp','grooves-night.webp'):
        source=next(p/file for p in [HERE,ROOT/'public/next',ROOT/'media/surfaces'] if (p/file).is_file())
        shutil.copyfile(source,app/'next'/file)
    # Test tactile controls using the existing routing of gain/input/update.
    mixer=app/'next/console.js'
    old=subprocess.check_output(['git','show',BASE+':public/next/console.js'],cwd=ROOT).decode()
    old=old.replace("${fader('vnInput','Мой голос',100,'mic')}","${dialControl('vnInput','Мой голос','mic')}")
    old=old.replace("${fader('vnOutput','Голоса участников',100,'headphones')}","${dialControl('vnOutput','Приём','headphones')}")
    old=old.replace('<h3>Громкость</h3>', '<h3>Уровни<button class="vn-button vn-icon" data-dial-mode type="button"></button></h3>')
    old=old.replace('    panel.addEventListener(\'input\',mixInput);', "    connectDials(panel);\n    panel.addEventListener('input',mixInput);")
    old=old.replace('  paintSlider(slider);', '  if(slider.parentElement.classList.contains("vn-knob-body"))reflectDial(slider);\n  paintSlider(slider);')
    mixer.write_text("import {connectDials,dialControl,reflectDial} from './dials.js';\n"+old)
    return app


if __name__=='__main__':
    from argparse import ArgumentParser
    args=ArgumentParser(description=__doc__)
    args.add_argument('dest',type=Path)
    args.add_argument('--update',action='store_true')
    opt=args.parse_args()
    print(prepare(opt.dest,update=opt.update))
