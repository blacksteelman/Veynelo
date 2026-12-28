use std::{env, path::PathBuf, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    for key in ["LAB_INDEX_SHA256", "LAB_WORKER_SHA256"] {
        println!("cargo:rerun-if-env-changed={key}");
        let value = env::var(key).unwrap_or_default();
        let pinned = value.len() == 64
            && value
                .bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b));
        assert!(pinned || value.is_empty(), "Invalid {key}");
        assert!(
            pinned || env::var("PROFILE").unwrap() != "release",
            "For release use tools/desktop_build.py with a verified local UI build"
        );
        println!("cargo:rustc-env={key}={value}");
    }
    if env::var("CARGO_CFG_TARGET_OS").unwrap() != "windows" {
        return;
    }
    assert_eq!(env::var("CARGO_CFG_TARGET_ARCH").unwrap(), "x86_64");
    for file in ["desktop.manifest", "desktop.rc", "../../public/icon.ico"] {
        println!("cargo:rerun-if-changed={file}");
    }
    println!("cargo:rerun-if-env-changed=WINDRES");
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let msvc = env::var("CARGO_CFG_TARGET_ENV").unwrap() == "msvc";
    let dest = out.join(if msvc { "desktop.res" } else { "desktop.o" });
    let mut rc = if msvc {
        let mut command = Command::new("rc.exe");
        command
            .arg("/nologo")
            .arg(format!("/fo{}", dest.display()))
            .arg("desktop.rc");
        command
    } else {
        let tool = env::var_os("WINDRES").unwrap_or_else(|| {
            if cfg!(windows) {
                "windres"
            } else {
                "x86_64-w64-mingw32-windres"
            }
            .into()
        });
        let mut command = Command::new(tool);
        command
            .args(["-J", "rc", "-O", "coff", "-i", "desktop.rc", "-o"])
            .arg(&dest);
        if let Ok(cc) = env::var("CC_x86_64_pc_windows_gnu") {
            command
                .arg(format!("--preprocessor={cc}"))
                .args(["--preprocessor-arg=-E", "--preprocessor-arg=-xc"]);
        }
        command
    };
    assert!(
        rc.status()
            .expect("rc.exe or MinGW windres is required")
            .success()
    );
    println!(
        "cargo:rustc-link-arg-bin=veynelo-desktop-lab={}",
        dest.display()
    );
}
