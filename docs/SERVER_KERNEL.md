# Нижняя граница Linux для статического veynelo-lab

Актуальные повторные прогоны версии 0.2.0 находятся в [отчёте по сводной сборке](SERVER_VERIFICATION.md). Для дополнительной проверки запуска и остановки coturn укажите `--relay /путь/к/turnserver`. Тест сверяет закреплённую сумму и включает только выбранный двоичный файл в одноразовый RAM-диск. Ниже сохранена исходная контрольная точка.


Проверяли дополнение и поставленный сервер 17.0.41, оба для x86-64. В [полном отчёте](SERVER_VERIFICATION.md) приведены суммы программ и проверки на современной машине. Эта проверка отвечает на более узкий вопрос о системных вызовах и поддержке файловой системы. Устаревшие ядра использованы только для изолированных тестов. Для работы выбирайте актуальный дистрибутив с обновлениями безопасности.

## Результат

| Ядро | Наблюдение |
|---|---|
| [3.17.0](../qa/evidence/server_kernel_3_17.json) | Прямой запуск статического файла внутри гостевой ОС под UID 1000. В режиме `--guarded` проверены готовность HTTP, билет канала, подписка SSE, два POST с одним UUID, квитанция, одна доставка, SIGTERM, копирование, восстановление и побайтовое сравнение файла истории |
| [3.16.0](../qa/evidence/server_kernel_3_16.json) | Программа под UID 1000 завершилась с `atomic_publish_failed` на попытке опубликовать новый профиль в tmpfs. До запуска дочернего сервера и проверки seccomp дело не дошло |

На обычном ядре Linux 3.17 появился отдельный системный вызов [seccomp(2)](https://man7.org/linux/man-pages/man2/seccomp.2.html). Через него `seccompiler 0.5.0` устанавливает сетевое ограничение перед запуском сервера. Нужны `CONFIG_SECCOMP` и `CONFIG_SECCOMP_FILTER`. Также важна поддержка [renameat2(RENAME_NOREPLACE)](https://man7.org/linux/man-pages/man2/rename.2.html) используемой файловой системой. В tmpfs она появилась в 3.17. Версия ядра сама по себе не гарантирует доступ к этим функциям. Контейнер, ограничения `/proc` и конкретная файловая система могут менять результат.

При первом старте сразу после загрузки 3.17 в эмуляторе контроль готовности завершился ошибкой `health_timeout`. На свежем ядре ещё шла инициализация пула случайных данных. После ожидания полного интервала пополнения и чтения из `/dev/urandom` ядро сообщило об инициализации пула, проверка прошла. Сценарий отсчитывает 61 секунду по гостевым часам с ускорением простоя через `-icount`. Настройки генератора, ограничения сети и таймауты программы сохранены. Для измерения времени такой запуск непригоден.

## Повтор проверки

[Сценарий](../qa/server_kernel.py) создаёт временный initramfs в памяти и запускает QEMU от обычного пользователя. Используется TCG с одним виртуальным CPU, 384 МиБ памяти, virtio-rng, без сетевых адаптеров, дисков, каталогов хоста и KVM. Гостевой init подготавливает `/proc`, `/dev`, `/sys`, tmpfs и loopback, затем запускает проверку под непривилегированной учётной записью. В образ входят BusyBox static, поставленный сервер, дополнение и только `index.html` клиента. Браузер в гостевой системе не требуется. В JSON попадают фиксированные названия стадий, версии и контрольные суммы.

Для запуска нужны доверенные локальные bzImage и статический BusyBox с `sh`, `su`, `ip`, `wget` и основными файловыми утилитами. Проверены BusyBox 1.37.0 и QEMU 10.0.13. Если прошивка установлена отдельно от QEMU, укажите пути к SeaBIOS и каталогу QEMU через `--bios` и `--firmware`. Задайте `VEYNELO_QA_SERVER` и `VEYNELO_LAB` для варианта musl по [инструкции](SERVER_LAB.md).

```bash
RESULTS="$(mktemp -d)"
python3 qa/server_kernel.py "$RESULTS/linux-3.17.json" \
  --kernel "$KERNELS/linux-3.17/arch/x86/boot/bzImage" --busybox "$BUSYBOX"
python3 qa/server_kernel.py "$RESULTS/linux-3.16.json" \
  --kernel "$KERNELS/linux-3.16/arch/x86/boot/bzImage" --busybox "$BUSYBOX" \
  --expect-refusal atomic_publish_failed
```

## Происхождение тестовых ядер

Взяты архивы [kernel.org](https://cdn.kernel.org/pub/linux/kernel/v3.x/) с SHA-256, совпавшими с `sha256sums.asc` этого каталога.

| Архив | SHA-256 |
|---|---|
| linux-3.17.tar.xz | `f5153ec93c5fcd41b247950e6a9bcbc63fa87beafd112c133a622439a0f76251` |
| linux-3.16.tar.xz | `4813ad7927a7d92e5339a873ab16201b242b2748934f12cb5df9ba2cfe1d77a0` |

Тестовые ядра собирались локально с GCC 14.2 и GNU binutils 2.44. Для совместимости со старым деревом применены четыре поправки только в распакованных временных каталогах ядра.

1. Заголовок `include/linux/compiler-gcc14.h` ссылается на `compiler-gcc4.h`.
2. В `arch/x86/tools/relocs.c` случай `R_X86_64_PLT32` обрабатывается вместе с `R_X86_64_PC32`.
3. В `arch/x86/kernel/head_64.S` пятибайтовый переход к `early_idt_handler` записан как `.byte 0xe9` и `.long early_idt_handler - . - 4`. Так сохраняется размер раннего обработчика, ожидаемый исходным кодом ядра.
4. В `arch/x86/kernel/vmlinux.lds.S` добавлен `*(COMMON)` после `*(.bss)` внутри секции BSS для сборки с `-fcommon`.

Изменения не затрагивают системные вызовы, сетевые фильтры и файловые системы. В состав продукта ядра, их исходники, QEMU и BusyBox не входят. При повторной сборке метаданные ядра, в том числе время, влияют на хеш bzImage.

В каждом подготовленном каталоге исходников применялся один набор настроек. `allnoconfig` устанавливает зависящие от версии параметры согласно Kconfig. Пример для Bash воспроизводит исходный набор.

```bash
options=(
  64BIT X86_64 EXPERT EMBEDDED SYSVIPC POSIX_MQUEUE HIGH_RES_TIMERS FUTEX
  SHMEM AIO EPOLL SIGNALFD TIMERFD EVENTFD ADVISE_SYSCALLS BPF AUDIT PRINTK
  BUG FILE_LOCKING MULTIUSER UID16 POSIX_TIMERS KERNEL_GZIP BLK_DEV_INITRD
  RD_GZIP SYSFS PROC_FS PROC_SYSCTL TMPFS BINFMT_ELF BINFMT_SCRIPT BLOCK
  SYSCTL BASE_FULL SYSFS_SYSCALL ELF_CORE COREDUMP DEVTMPFS ARCH_RANDOM
  X86_RDRAND X86_LOCAL_APIC X86_IO_APIC RELOCATABLE RANDOMIZE_BASE
  CC_STACKPROTECTOR CC_STACKPROTECTOR_STRONG SECURITY SECURITYFS SECCOMP
  SECCOMP_FILTER NET PACKET UNIX INET NETDEVICES NET_CORE TTY SERIAL_8250
  SERIAL_8250_CONSOLE SERIAL_CORE SERIAL_CORE_CONSOLE EARLY_PRINTK HPET_TIMER
  X86_MSR X86_CPUID INOTIFY_USER PCI PCI_GOANY PCI_DIRECT VIRTIO VIRTIO_PCI
  HW_RANDOM HW_RANDOM_VIRTIO
)
printf 'CONFIG_%s=y\n' "${options[@]}" > init.config
export HOSTCFLAGS="-O2 -fcommon -std=gnu89"
export KCFLAGS="-fno-pie -fcommon -Wno-error=incompatible-pointer-types \
-Wno-error=implicit-function-declaration -Wno-error=int-conversion \
-Wno-error=return-type -Wno-error=implicit-int"
KCONFIG_ALLCONFIG="$PWD/init.config" make ARCH=x86_64 HOSTCFLAGS="$HOSTCFLAGS" \
  KCFLAGS="$KCFLAGS" -j2 allnoconfig
nice -n 15 make ARCH=x86_64 HOSTCFLAGS="$HOSTCFLAGS" KCFLAGS="$KCFLAGS" -j2 bzImage
```
