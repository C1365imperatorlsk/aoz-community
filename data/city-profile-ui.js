const CityProfileUI = (() => {
  'use strict';
  function install({root, meta, table, engines, lang, buildingName, resourceNames, fmt, storage: deviceStorage,
      cloudRequest, telegramCredential, telegramLink, goals = null, stockLocale = lang, recoveryIdentity, revealFeedback = () => {}}) {
    let storage, accountId, cloud, verification;
    let data, status, writable, baseline, currentRaw, original;
    let pending = null, fileRequest = 0, readingFile = false, pickingFile = false, smartImport, stockImport, cloudSlot, cloudPrompt, goalView;
    function load(loaded = CityProfile.load(storage, meta)) {
      ({data, state: status, writable, baseline, raw: currentRaw} = loaded);
      original = loaded.raw;
    }
    function updateScope() {
      const credential = cloudRequest ? telegramCredential() : '';
      const launchChanged = verification?.credential !== credential;
      if (launchChanged) {
        verification?.controller?.abort();
        verification = {credential, candidate: credential && CityProfileSync.account(credential)};
      }
      const next = verification.accountId || null;
      if (storage && next === accountId) return launchChanged;
      cloud?.close();
      accountId = next;
      storage = next ? CityProfileSync.scopedStorage(deviceStorage, next) : deviceStorage;
      cloudPrompt = null;
      load();
      const verifiedCredential = verification.credential;
      cloud = next ? CityProfileSync.create({
        storage, meta, accountId, credential: () => telegramCredential() === verifiedCredential ? verifiedCredential : '',
        request: cloudRequest, online: () => navigator.onLine !== false, canReplace: canReceiveCloud,
        onReplace: () => { load(); render(); }, onChange: game => { if (game === data.version) renderCloud(); }
      }) : null;
      return true;
    }
    async function verify(force = false) {
      const launch = verification;
      if (!launch.candidate || launch.accountId || launch.controller || hasDraft() || (!force && launch.status)) return;
      const controller = new AbortController();
      launch.controller = controller;
      launch.status = 'checking';
      render();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const account = await CityProfileSync.identify({storage: deviceStorage, initData: launch.credential,
          request: cloudRequest, online: () => navigator.onLine !== false, signal: controller.signal});
        if (controller.signal.aborted || telegramCredential() !== launch.credential) return;
        launch.accountId = account;
        launch.status = undefined;
      } catch (error) {
        launch.status = error.message === 'auth' ? 'auth' : navigator.onLine === false ? 'unverifiedOffline' : 'unverifiedError';
      } finally {
        clearTimeout(timeout);
        launch.controller = undefined;
        if (verification === launch) {
          if (launch.status === 'checking') launch.status = 'unverifiedError';
          render();
          if (launch.accountId) activate(true);
        }
      }
    }
    function hasDraft() {
      return Boolean(readingFile || pickingFile || pending || smartImport?.hasDraft() || stockImport?.hasDraft() || cloudPrompt ||
        document.activeElement?.matches('[data-city-stock][aria-invalid="true"]'));
    }
    function canReceiveCloud() {
      return writable && status !== 'saveError' && !hasDraft();
    }
    const node = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    };
    const w = () => globalThis.aozEarlyCopy?.city || cityProfileWords[lang()] || cityProfileWords.en;
    const guestNotice = () => deviceStorage.sessionOnly ? HubGuestNotice.text(stockLocale()) : '';
    const profile = () => data.profiles[data.version];
    let saveLabel, result, transfer, textArea, message, recoverySlot;
    const statusKeys = {saved: 'saved', new: 'fresh', upgraded: 'upgraded', repaired: 'repaired', loadError: 'loadError', newer: 'newer', storageError: 'storageError', backupFailed: 'backupFailed'};
    const warnings = ['repaired', 'loadError', 'newer', 'storageError', 'backupFailed', 'saveError', 'localRecovered'];
    function button(text, action) {
      const b = node('button', 'cpButton', text); b.type = 'button'; b.onclick = action; return b;
    }
    function labelStatus() {
      if (status === 'saved' && deviceStorage.sessionOnly) {
        saveLabel.textContent = guestNotice();
      } else if (status !== 'localRecovered') {
        saveLabel.textContent = w()[statusKeys[status] || 'saveError'];
      } else if (deviceStorage.accountScoped) {
        saveLabel.textContent = cityAccountEditBackedUp[stockLocale()] || cityAccountEditBackedUp.en;
      } else {
        saveLabel.textContent = (globalThis.aozEarlyCopy?.sync || citySyncWords[lang()]).localRecovered;
      }
      saveLabel.className = 'cpStatus' + (warnings.includes(status) ? ' warn' : '');
    }
    function editLocally(edit) {
      const scope = storage;
      if (!scope.exclusive) return edit();
      const result = scope.exclusive(() => {
        if (scope !== storage || updateScope()) { render(); activate(); return 'changed'; }
        return edit();
      });
      return result?.catch ? result.catch(() => {
        if (scope === storage && saveLabel) { status = 'saveError'; labelStatus(); }
        return 'changed';
      }) : result;
    }
    function save(options = {}) {
      if (updateScope()) { render(); activate(); return false; }
      pending = null; fileRequest++; readingFile = pickingFile = false; transfer?.replaceChildren();
      if (!writable) { labelStatus(); return false; }
      // The first write over a stored text that was never confirmed valid keeps a pinned copy of it.
      const guarded = accountId || deviceStorage.accountScoped;
      const condition = guarded ? {ifCurrent: currentRaw} : {};
      const ok = CityProfile.save(storage, data, meta, {baseline, reason: baseline === null ? 'original' : 'overwrite', ...condition, ...options});
      if (!ok && guarded) {
        try {
          if (storage.getItem(CityProfile.storageKey) !== currentRaw &&
              CityProfile.keepBackup(storage, CityProfile.serialize(data, meta), 'sync')) {
            load();
            status = 'localRecovered';
            render();
            return false;
          }
        } catch {}
      }
      if (ok) currentRaw = baseline = CityProfile.serialize(data, meta);
      status = ok ? 'saved' : 'saveError';
      labelStatus();
      if (recoverySlot) recovery(recoverySlot);
      if (ok) for (const game of CityProfile.games) cloud?.schedule(game, true);
      return ok;
    }
    function fileName(kind) { return 'AOZ-my-city-' + kind + new Date().toISOString().slice(0, 10) + '.json'; }
    function commitDetails(action, changes) {
      if (updateScope()) { render(); activate(); return 'changed'; }
      if (!writable) return 'unavailable';
      const previous = data, before = currentRaw;
      try {
        if (storage.getItem(CityProfile.storageKey) !== currentRaw) { load(); return 'changed'; }
        const next = action === 'undo' ? CityProfile.undoDetails(data, data.version) :
          CityProfile.applyDetails(data, data.version, changes);
        if (!next) return 'unchanged';
        data = next;
        const options = {ifCurrent: currentRaw, backup: true, reason: baseline === null ? 'original' : 'import'};
        if (save(options)) return action === 'undo' ? 'undone' : 'saved';
      } catch {}
      if (currentRaw === before) data = previous;
      return 'changed';
    }
    function offer(text, name) {
      const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
      const a = node('a'); a.href = url; a.download = name;
      root.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    function stamp(at) {
      const date = at ? new Date(at) : null;
      if (!date || Number.isNaN(date.getTime())) return '—';
      try { return new Intl.DateTimeFormat(lang() === 'zh' ? 'zh-Hant' : lang(), {dateStyle: 'medium', timeStyle: 'short'}).format(date); }
      catch { return date.toISOString().slice(0, 16).replace('T', ' '); }
    }
    // Explicit recovery after a profile could not be read: the original text is kept before anything is written.
    function resume() {
      if (updateScope()) { render(); activate(); return; }
      writable = true;
      if (!save({reason: 'original'}) && status !== 'localRecovered') { writable = false; status = 'backupFailed'; }
      render();
    }
    // Shown while the original text has not been kept yet and saving is blocked or failing.
    function recovery(slot) {
      slot.replaceChildren();
      if (!original || baseline !== null || (writable && !['saveError', 'backupFailed'].includes(status))) return;
      const box = node('div', 'cpNotice cpRecovery'); box.setAttribute('role', 'alert');
      if (!writable) box.append(node('p', '', w().blocked));
      const actions = node('div', 'cpActions'), copyArea = node('div');
      actions.append(button(w().downloadOriginal, () => {
        offer(original, fileName('original-'));
        // Some in-app browsers ignore downloads, so the text is also shown for manual copying.
        const label = node('label', 'cpField', w().backupText), text = node('textarea', 'cpBackupText'), note = node('p', 'cpHint');
        text.readOnly = true; text.value = original; text.dir = 'ltr'; label.append(text); note.setAttribute('role', 'status');
        copyArea.replaceChildren(label, button(w().copy, async () => {
          try { await navigator.clipboard.writeText(original); note.textContent = w().copied; }
          catch { text.focus(); text.select(); note.textContent = w().copyManual; }
        }), note);
      }));
      if (!writable) actions.append(button(w().resume, () => editLocally(resume)));
      box.append(actions, copyArea);
      if (!writable) box.append(node('p', 'cpHint', w().resumeHint));
      slot.append(box);
    }
    function select(parent, title, key, values, value, onChange) {
      const label = node('label', 'cpField', title), input = node('select');
      input.dataset.cityField = key;
      for (const [v, text] of values) input.add(new Option(text, v === null ? '' : String(v)));
      input.value = value === null ? '' : String(value);
      input.onchange = () => onChange(input.value === '' ? null : Number(input.value));
      label.append(input); parent.append(label); return input;
    }
    function renderResult() {
      goalView?.render();
      const words = w(), p = profile(), names = resourceNames();
      result.replaceChildren(node('h3', '', words.result));
      const estimate = CityProfile.estimate(p, meta, table, engines);
      if (estimate.state !== 'ready') {
        result.append(node('p', estimate.state === 'invalidLevels' ? 'warn' : '', words[estimate.state]));
        if (estimate.invalid) result.append(node('p', '', estimate.invalid.map(buildingName).join(' · ')));
        return;
      }
      const {plan, assumed, lower, current} = estimate;
      const incomplete = plan.missing.length > 0 || plan.cycles.length > 0;
      result.append(node('p', 'cpRange', fmt(p.levels.main) + ' → ' + fmt(p.target)));
      if (!plan.steps.length) result.append(node('p', '', words.complete));
      if (incomplete) result.append(node('p', 'warn', words.partial));
      if (plan.review.length) result.append(node('p', 'warn', words.note));
      const renderLevelNotice = (keys, key) => {
        if (keys.length) result.append(node('p', 'cpNotice', words[key] + ' ' + keys.map(k => buildingName(k) + ' ' + fmt(current[k] || 0)).join(' · ')));
      };
      renderLevelNotice(lower, 'lower');
      const grid = node('div', 'cpBudget');
      const {values,approximate} = typeof CityStockUI === 'undefined' ? {values:p.stock,approximate:[]} : CityStockUI.effective(storage,data.version,p.stock);
      for (const [i, line] of CityProfile.budget(plan, values).entries()) {
        if (i === 5 && line.cost === 0 && !incomplete) continue;
        const card = node('div', 'cpResource'); card.dataset.cityResource = String(i);
        card.append(node('h4', '', names[i]));
        const missing = !incomplete && line.cost === 0 ? words.enough : line.have === null ? words.enterStock : incomplete ? (line.missing > 0 ? (approximate[i] ? '≈ ≥ ' : '≥ ') + fmt(line.missing) : words.unknownTotal) : approximate[i] ? '≈ ' + fmt(line.missing) : line.missing === 0 ? words.enough : fmt(line.missing);
        for (const [title, value] of [[words.cost, (incomplete ? '≥ ' : '') + fmt(line.cost)], [words.have, line.have === null ? '—' : (approximate[i] ? '≈ ' : '') + fmt(line.have)], [words.missing, missing]]) {
          const row = node('div', title === words.missing ? 'line cpBalance' : 'line');
          const amount = node('strong'); amount.append(node('bdi', '', value));
          row.append(node('span', '', title), amount); card.append(row);
        }
        grid.append(card);
      }
      result.append(grid);
      renderLevelNotice(assumed, 'assumed');
      if (plan.steps.length) {
        const details = node('details', 'cpSequence'), list = node('ol');
        details.append(node('summary', '', words.sequence));
        for (const step of plan.steps) list.append(node('li', '', buildingName(step.k) + ' → ' + fmt(step.l)));
        details.append(list); result.append(details);
      }
      result.append(node('p', 'cpHint', words.note));
    }
    function backupText() { return CityProfile.serialize(data, meta, 2); }
    function showText() {
      fileRequest++; pending = null; readingFile = pickingFile = false;
      transfer.replaceChildren();
      const label = node('label', 'cpField', w().backupText); textArea = node('textarea', 'cpBackupText');
      textArea.readOnly = true; textArea.value = backupText(); textArea.dir = 'ltr'; label.append(textArea);
      message = node('p', 'cpHint'); message.setAttribute('role', 'status');
      transfer.append(label, button(w().copy, async () => {
        try { await navigator.clipboard.writeText(textArea.value); message.textContent = w().copied; }
        catch { textArea.focus(); textArea.select(); message.textContent = w().copyManual; }
      }), message);
    }
    function download() {
      offer(backupText(), fileName(''));
      showText();
    }
    const jsonRecoveryCopy = {
      ru: ['Восстановить профиль из JSON', 'Проверьте файл и аккаунт. Подтверждение заменит данные города для этого аккаунта.', 'Профиль или аккаунт изменились. Выберите файл заново.', 'Подтвердите вход в Telegram, чтобы восстановить профиль.'],
      en: ['Restore profile from JSON', 'Check the file and destination account. Confirming replaces city data for this account.', 'The profile or account changed. Select the file again.', 'Verify your Telegram account to restore a profile.'],
      es: ['Restaurar perfil desde JSON', 'Revisa el archivo y la cuenta de destino. Al confirmar, se reemplazarán los datos de ciudad de esta cuenta.', 'El perfil o la cuenta cambió. Vuelve a seleccionar el archivo.', 'Verifica tu cuenta de Telegram para restaurar un perfil.'],
      ar: ['استعادة الملف الشخصي من JSON', 'راجع الملف والحساب المستهدف. سيؤدي التأكيد إلى استبدال بيانات المدينة لهذا الحساب.', 'تغيّر الملف الشخصي أو الحساب. اختر الملف مرة أخرى.', 'تحقق من حسابك على تيليجرام لاستعادة الملف الشخصي.'],
      vi: ['Khôi phục hồ sơ từ JSON', 'Kiểm tra tệp và tài khoản đích. Xác nhận sẽ thay thế dữ liệu thành phố của tài khoản này.', 'Hồ sơ hoặc tài khoản đã thay đổi. Hãy chọn lại tệp.', 'Xác minh tài khoản Telegram để khôi phục hồ sơ.'],
      zh: ['從 JSON 還原檔案', '請檢查檔案和目標帳號。確認後將取代此帳號的城市資料。', '檔案或帳號已變更。請重新選擇檔案。', '請先驗證 Telegram 帳號再還原檔案。'],
      'zh-hans': ['从 JSON 恢复档案', '请检查文件和目标账号。确认后将替换此账号的城市数据。', '档案或账号已更改。请重新选择文件。', '请先验证 Telegram 账号再恢复档案。'],
      hr: ['Vrati profil iz JSON-a', 'Provjerite datoteku i odredišni račun. Potvrdom zamjenjujete podatke o gradu na ovom računu.', 'Profil ili račun je promijenjen. Ponovno odaberite datoteku.', 'Potvrdite Telegram račun za vraćanje profila.'],
      it: ['Ripristina il profilo da JSON', 'Controlla il file e l’account di destinazione. La conferma sostituisce i dati della città per questo account.', 'Il profilo o l’account è cambiato. Seleziona di nuovo il file.', 'Verifica il tuo account Telegram per ripristinare il profilo.'],
      de: ['Profil aus JSON wiederherstellen', 'Prüfe die Datei und das Zielkonto. Die Bestätigung ersetzt die Stadtdaten für dieses Konto.', 'Profil oder Konto wurde geändert. Wähle die Datei erneut aus.', 'Bestätige dein Telegram-Konto, um ein Profil wiederherzustellen.', 'Profile ersetzen', 'Abbrechen', 'Inhalt der Sicherung', 'Profile wiederhergestellt', 'Speichern fehlgeschlagen', 'Die Datei ist keine gültige Profilsicherung.', 'Die Bestätigung ersetzt die Stadtdaten auf diesem Gerät.'],
      nl: ['Profiel herstellen uit JSON', 'Controleer het bestand en het doelaccount. Bevestigen vervangt de stadsgegevens voor dit account.', 'Het profiel of account is gewijzigd. Selecteer het bestand opnieuw.', 'Verifieer je Telegram-account om een profiel te herstellen.', 'Profielen vervangen', 'Annuleren', 'Inhoud van de back-up', 'Profielen hersteld', 'Opslaan mislukt', 'Het bestand is geen geldige profielback-up.', 'Bevestigen vervangt de stadsgegevens op dit apparaat.'],
      fr: ['Restaurer le profil depuis un fichier JSON', 'Vérifiez le fichier et le compte de destination. La confirmation remplacera les données de la ville pour ce compte.', 'Le profil ou le compte a changé. Sélectionnez de nouveau le fichier.', 'Vérifiez votre compte Telegram pour restaurer un profil.', 'Remplacer les profils', 'Annuler', 'Contenu de la sauvegarde', 'Profils restaurés', 'Échec de l’enregistrement', 'Ce fichier n’est pas une sauvegarde de profil valide.', 'La confirmation remplacera les données de la ville sur cet appareil.'],
      ja: ['JSONからプロフィールを復元', 'ファイルと復元先アカウントを確認してください。確定すると、このアカウントの都市データが置き換わります。', 'プロフィールまたはアカウントが変更されました。ファイルを選び直してください。', 'プロフィールを復元するには、Telegramアカウントを確認してください。', 'プロフィールを置き換える', 'キャンセル', 'バックアップの内容', 'プロフィールを復元しました', '保存できませんでした', '有効なプロフィールバックアップではありません。', '確定すると、この端末の都市データが置き換わります。'],
      ko: ['JSON에서 프로필 복원', '파일과 대상 계정을 확인하세요. 확인하면 이 계정의 도시 데이터가 바뀝니다.', '프로필 또는 계정이 변경되었습니다. 파일을 다시 선택하세요.', '프로필을 복원하려면 Telegram 계정을 인증하세요.', '프로필 교체', '취소', '백업 내용', '프로필을 복원했습니다', '저장하지 못했습니다', '유효한 프로필 백업 파일이 아닙니다.', '확인하면 이 기기의 도시 데이터가 바뀝니다.'],
      th: ['กู้คืนโปรไฟล์จาก JSON', 'ตรวจสอบไฟล์และบัญชีปลายทาง การยืนยันจะแทนที่ข้อมูลเมืองของบัญชีนี้', 'โปรไฟล์หรือบัญชีมีการเปลี่ยนแปลง โปรดเลือกไฟล์ใหม่', 'ยืนยันบัญชี Telegram เพื่อกู้คืนโปรไฟล์', 'แทนที่โปรไฟล์', 'ยกเลิก', 'เนื้อหาของข้อมูลสำรอง', 'กู้คืนโปรไฟล์แล้ว', 'บันทึกไม่สำเร็จ', 'ไฟล์นี้ไม่ใช่ข้อมูลสำรองของโปรไฟล์ที่ถูกต้อง', 'การยืนยันจะแทนที่ข้อมูลเมืองบนอุปกรณ์นี้'],
      tr: ['Profili JSON’dan geri yükle', 'Dosyayı ve hedef hesabı kontrol et. Onaylarsan bu hesabın şehir verileri değiştirilir.', 'Profil veya hesap değişti. Dosyayı yeniden seç.', 'Profili geri yüklemek için Telegram hesabını doğrula.', 'Profilleri değiştir', 'İptal', 'Yedek içeriği', 'Profiller geri yüklendi', 'Kaydedilemedi', 'Bu dosya geçerli bir profil yedeği değil.', 'Onaylarsan bu cihazdaki şehir verileri değiştirilir.'],
      pl: ['Przywróć profil z pliku JSON', 'Sprawdź plik i konto docelowe. Potwierdzenie zastąpi dane miasta na tym koncie.', 'Profil lub konto uległo zmianie. Wybierz plik ponownie.', 'Zweryfikuj konto Telegram, aby przywrócić profil.', 'Zastąp profile', 'Anuluj', 'Zawartość kopii zapasowej', 'Profile przywrócono', 'Nie udało się zapisać', 'Ten plik nie jest prawidłową kopią zapasową profilu.', 'Potwierdzenie zastąpi dane miasta na tym urządzeniu.'],
      ms: ['Pulihkan profil daripada JSON', 'Semak fail dan akaun destinasi. Pengesahan akan menggantikan data bandar dalam akaun ini.', 'Profil atau akaun telah berubah. Pilih semula fail.', 'Sahkan akaun Telegram anda untuk memulihkan profil.', 'Gantikan profil', 'Batal', 'Kandungan sandaran', 'Profil telah dipulihkan', 'Gagal menyimpan', 'Fail ini bukan sandaran profil yang sah.', 'Pengesahan akan menggantikan data bandar pada peranti ini.'],
      id: ['Pulihkan profil dari JSON', 'Periksa berkas dan akun tujuan. Konfirmasi akan mengganti data kota di akun ini.', 'Profil atau akun telah berubah. Pilih ulang berkas.', 'Verifikasi akun Telegram untuk memulihkan profil.', 'Ganti profil', 'Batal', 'Isi cadangan', 'Profil berhasil dipulihkan', 'Gagal menyimpan', 'Berkas ini bukan cadangan profil yang valid.', 'Konfirmasi akan mengganti data kota pada perangkat ini.'],
      pt: ['Restaurar perfil do JSON', 'Confira o arquivo e a conta de destino. A confirmação substitui os dados da cidade nesta conta.', 'O perfil ou a conta mudou. Selecione o arquivo novamente.', 'Verifique a sua conta do Telegram para restaurar o perfil.'],
  ka: ["პროფილის აღდგენა JSON-იდან","შეამოწმეთ ფაილი და ანგარიში. დადასტურების შემდეგ ამ ანგარიშის ქალაქის მონაცემები ჩანაცვლდება.","პროფილი ან ანგარიში შეიცვალა. ხელახლა აირჩიეთ ფაილი.","პროფილის აღსადგენად დაადასტურეთ Telegram-ის ანგარიში."]
    };
    const recoveryWords = () => jsonRecoveryCopy[stockLocale()] || jsonRecoveryCopy[lang()] || jsonRecoveryCopy.en;
    const conflictWords = () => cityConflictFileWords[stockLocale()] || cityConflictFileWords.en;
    function importDestination() {
      if (recoveryIdentity) {
        try {
          const identity = recoveryIdentity();
          if (!identity?.accountId || !identity.label) return null;
          return {...identity, accountId: String(identity.accountId), cloud: true,
            generation: identity.generation ?? telegramCredential?.()};
        } catch { return null; }
      }
      if (cloudRequest && verification?.credential) return accountId && verification.credential === telegramCredential()
        ? {accountId, label: String(accountId), cloud: true, generation: verification.credential} : null;
      return {accountId: null, cloud: false};
    }
    function importSnapshot() {
      const destination = importDestination();
      if (!destination) return null;
      try {
        const raw = storage.getItem(CityProfile.storageKey);
        // Reject stale UIs rather than asking to replace content not loaded in this view.
        return raw === currentRaw ? {scope: storage, raw, destination} : null;
      } catch { return null; }
    }
    function snapshotMatches(snapshot) {
      const current = importSnapshot(), original = snapshot?.destination;
      return Boolean(current && original && current.scope === snapshot.scope && current.raw === snapshot.raw &&
        current.destination.cloud === original.cloud && current.destination.accountId === original.accountId &&
        current.destination.generation === original.generation && current.destination.revision === original.revision);
    }
    function discardTransfer() {
      ++fileRequest; pending = null; readingFile = pickingFile = false; transfer.replaceChildren();
    }
    function transferWarning(text) {
      const warning = node('p', 'warn', text);
      warning.setAttribute('role', 'alert');
      transfer.append(warning);
      revealFeedback(warning);
    }
    function staleTransfer() {
      // Reload the current version so the next file choice starts from the right state.
      load(); render();
      message.textContent = recoveryWords()[2];
      message.closest('details').open = true;
      revealFeedback(message);
    }
    function offerReplacement(imported, done, snapshot, fileLabel, slot = transfer) {
      const choice = {imported, snapshot};
      pending = choice;
      const fallback = recoveryWords(), words = w(), destination = snapshot.destination;
      const intro = node('p', '', destination.cloud ? fallback[1] : fallback[10] || words.importReady);
      slot.append(intro);
      if (destination.cloud) {
        const account = node('p', 'cpHint', 'Telegram: ');
        account.append(node('bdi', '', destination.label));
        slot.append(account);
      }
      if (fileLabel) slot.append(node('p', 'cpHint', fileLabel));
      const preview = node('details', 'cpSequence'); preview.open = true;
      const city = imported.profiles[imported.version], summary = node('p', 'cpHint',
        buildingName('main') + ': ' + (city.levels.main === null ? '—' : fmt(city.levels.main)));
      const parsed = node('textarea', 'cpBackupText'); parsed.value = JSON.stringify(JSON.parse(CityProfile.serialize(imported, meta)), null, 2);
      parsed.readOnly = true; parsed.dir = 'ltr'; parsed.setAttribute('aria-label', fallback[6] || words.backupText);
      preview.append(node('summary', '', fallback[6] || words.backupText), summary, parsed); slot.append(preview);
      const actions = node('div', 'cpActions');
      const confirm = button(fallback[4] || words.apply, () => editLocally(() => {
        // Ignore detached/replaced or double-tapped confirmations.
        if (pending !== choice || root.hidden) return;
        if (updateScope()) { render(); activate(); return; }
        if (!snapshotMatches(snapshot)) { staleTransfer(); return; }
        const previous = {data, writable, currentRaw};
        data = choice.imported; writable = true;
        const ok = save({ifCurrent: snapshot.raw, backup: true, reason: baseline === null ? 'original' : done});
        if (!ok && currentRaw === previous.currentRaw) {
          data = previous.data; writable = previous.writable;
        }
        render();
        message.textContent = ok ? recoveryWords()[7] || w().imported : recoveryWords()[8] || w().saveError;
        message.closest('details').open = true;
        revealFeedback(message);
      }));
      confirm.dataset.cityJsonConfirm = '';
      const cancel = button(fallback[5] || words.cancel, () => { if (pending === choice) discardTransfer(); });
      cancel.dataset.cityJsonCancel = '';
      actions.append(confirm, cancel); slot.append(actions);
      revealFeedback(intro);
    }
    function offerConflictFile(raw, snapshot, fileLabel) {
      const words = conflictWords(), destination = snapshot.destination;
      if (!destination.cloud || !destination.readCityArchive) throw Error('archive-account');
      const copies = destination.readCityArchive(raw);
      // Validate both copies before showing a choice or allowing either one to replace the city.
      const sources = ['local', 'cloud'];
      const profiles = sources.map(key => copies[key] === null ? null : CityProfile.parse(copies[key], meta));
      if (profiles.every(profile => profile === null)) { transferWarning(words[4]); return; }
      const request = fileRequest, choice = {snapshot};
      pending = choice;
      const group = node('fieldset', 'cpArchiveChoices'), title = node('legend', '', words[2]);
      const account = node('p', 'cpHint', 'Telegram: ');
      account.append(node('bdi', '', destination.label));
      group.append(title, account, node('p', 'cpHint', fileLabel));
      const decision = node('div'), buttons = [];
      const cancel = button(recoveryWords()[5] || w().cancel, () => {
        if (fileRequest === request) discardTransfer();
      });
      sources.forEach((key, i) => {
        const imported = profiles[i], card = node('div', 'cpArchiveCopy');
        card.dataset.cityArchivePreview = key;
        const pick = button(words[i], () => {
          if (!imported || request !== fileRequest || root.hidden) return;
          if (!snapshotMatches(snapshot)) { staleTransfer(); return; }
          buttons.forEach((item, j) => item.setAttribute('aria-pressed', String(i === j)));
          cancel.hidden = true; decision.replaceChildren();
          offerReplacement(imported, 'restore', snapshot, fileLabel + ' · ' + words[i], decision);
        });
        pick.dataset.cityArchiveSide = key; pick.setAttribute('aria-pressed', 'false');
        pick.disabled = !imported; buttons.push(pick); card.append(pick);
        if (imported) {
          for (const game of CityProfile.games) {
            const city = imported.profiles[game];
            const levels = Object.entries(city.levels).filter(([,value]) => value !== null)
              .map(([key,value]) => buildingName(key) + ' ' + fmt(value));
            const stock = resourceNames().flatMap((name, index) => city.stock[index] === '' ? [] : [name + ' ' + city.stock[index]]);
            card.append(node('p', 'cpHint', (game === 'global' ? 'Global' : 'V3') + ' · ' + w().target + ' ' +
              fmt(city.target) + (levels.length ? ' · ' + levels.join(' · ') : '')),
              node('p', 'cpHint', w().stock + ': ' + (stock.join(' · ') || '—')));
          }
          const details = node('details', 'cpSequence'), text = node('textarea', 'cpBackupText');
          text.readOnly = true; text.dir = 'ltr'; text.value = JSON.stringify(JSON.parse(copies[key]), null, 2);
          text.setAttribute('aria-label', words[i]);
          details.append(node('summary', '', recoveryWords()[6] || w().backupText), text);
          card.append(details);
        } else card.append(node('p', 'cpHint', words[4]));
        group.append(card);
      });
      cancel.dataset.cityJsonCancel = '';
      transfer.append(group, cancel, decision);
      revealFeedback(title);
    }
    function restorePrevious(item) {
      discardTransfer();
      if (!importDestination()) { transferWarning(recoveryWords()[3]); return; }
      const snapshot = importSnapshot();
      if (!snapshot) { staleTransfer(); return; }
      const checked = CityProfile.inspect(item.raw, meta);
      if (!['valid', 'upgraded', 'repaired'].includes(checked.kind)) {
        transferWarning(w().previousInvalid);
        return;
      }
      if (checked.kind === 'repaired') transfer.append(node('p', 'warn', w().repaired));
      offerReplacement(checked.data, 'restore', snapshot);
    }
    async function importFile(file, snapshot) {
      discardTransfer();
      if (!snapshotMatches(snapshot)) { staleTransfer(); return; }
      const request = fileRequest; readingFile = true;
      try {
        // Two 192 KiB sync snapshots plus the download envelope and indentation.
        if (file.size > 512 * 1024) throw new Error('city-size');
        const text = await file.text();
        if (request !== fileRequest || root.hidden) return;
        if (!snapshotMatches(snapshot)) { staleTransfer(); return; }
        const parsed = JSON.parse(text);
        if (parsed?.format === 'aoz-hub-conflict-backup') {
          offerConflictFile(parsed, snapshot, file.name);
        } else {
          if (file.size > 100000) throw new Error('city-size');
          offerReplacement(CityProfile.parse(text, meta), 'import', snapshot, file.name);
        }
      } catch (error) {
        if (request === fileRequest) transferWarning(error.message === 'archive-account' ? conflictWords()[3] :
          recoveryWords()[9] || w().importInvalid);
      } finally {
        if (request === fileRequest) readingFile = false;
      }
    }
    function cloudCopy(game, incoming) {
      const exported = CityProfile.empty(meta);
      exported.version = game;
      exported.profiles[game] = incoming;
      offer(CityProfile.serialize(exported, meta, 2), fileName('cloud-'));
    }
    function differences(device, server, words) {
      const rows = [];
      const diff = (title, left, right) => {
        if (left !== right) rows.push([title, left, right]);
      };
      const display = (value, toText = fmt) => value === null || value === undefined || value === '' ? '—' : toText(value);
      diff(w().target, display(device.target), display(server.target));
      for (const key of Object.keys(meta)) {
        diff(buildingName(key), display(device.levels[key]), display(server.levels[key]));
      }
      resourceNames().forEach((name, i) => diff(name, display(device.stock[i]), display(server.stock[i])));
      const localStats = device.systems?.details?.stats || {}, cloudStats = server.systems?.details?.stats || {};
      for (const stat of CityImportDetails.stats) {
        const toText = value => CitySmartImport.format(value, lang());
        const label = lang() === 'ka' && typeof CityImportGeorgianCopy !== 'undefined' ?
          CityImportGeorgianCopy.stats[stat.id] : stat.labels[lang()];
        diff(label, display(localStats[stat.id], toText), display(cloudStats[stat.id], toText));
      }
      if (!rows.length) return null;
      const table = node('table', 'cpCloudDiff');
      const header = node('tr');
      for (const title of ['', words.device, words.cloud]) {
        const heading = node('th', '', title); heading.scope = 'col'; header.append(heading);
      }
      const head = node('thead'), body = node('tbody');
      head.append(header); table.append(head, body);
      for (const [title, local, copy] of rows) {
        const row = node('tr'), heading = node('th', '', title);
        heading.scope = 'row'; row.append(heading);
        for (const value of [local, copy]) {
          const cell = node('td');
          cell.append(node('bdi', '', value)); row.append(cell);
        }
        body.append(row);
      }
      return table;
    }
    function renderCloud() {
      if (!cloudSlot) return;
      const game = data.version, words = globalThis.aozEarlyCopy?.sync || citySyncWords[lang()] || citySyncWords.en;
      const focused = cloudSlot.contains(document.activeElement) ? document.activeElement?.dataset.citySync : null;
      const panel = node('section', 'cpCloud');
      panel.append(node('h3', '', words.title));
      const actions = node('div', 'cpActions');
      const action = (id, title, callback, disabled = false) => {
        const control = button(title, callback);
        control.dataset.citySync = id;
        control.disabled = disabled; actions.append(control);
        return control;
      };
      function show() {
        if (actions.childElementCount) panel.append(actions);
        cloudSlot.replaceChildren(panel);
        if (focused) cloudSlot.querySelector('[data-city-sync="' + focused + '"]')?.focus({preventScroll: true});
      }
      if (!cloud) {
        const state = verification.status || (verification.candidate ? 'checking' : 'guest');
        panel.dataset.citySyncState = state;
        const notice = node('p', 'cpHint', words[state]);
        notice.setAttribute('role', 'status');
        panel.append(notice);
        if (state === 'unverifiedOffline' || state === 'unverifiedError')
          action('verify', words.verify, () => verify(true));
        if (state === 'guest' || state === 'auth') {
          const link = node('a', 'cpCloudLink', words.open);
          link.href = telegramLink; link.target = '_blank'; link.rel = 'noopener noreferrer';
          panel.append(link);
        }
        show(); return;
      }
      const view = cloud.view(game), {enabled, conflict} = view, busy = view.status === 'syncing';
      const state = view.status === 'enablePending' ? 'pending' : view.status;
      panel.dataset.citySyncState = state;
      const statusText = conflict !== undefined && !conflict?.data && state === 'conflict' ? words.cloudMissing : words[state];
      const notice = node('p', ['conflict', 'invalidCloud', 'storageError', 'auth', 'error', 'deleteConflict'].includes(state) ?
        'warn' : 'cpHint', statusText || words.pending);
      notice.setAttribute('role', 'status');
      panel.append(notice);
      if (state !== 'deletePending' && view.deletePending && state !== 'deleteConflict' && !busy)
        panel.append(node('p', 'cpHint', words.deletePending));
      if (cloudPrompt === 'delete') {
        panel.append(node('p', 'cpNotice', words.confirmDelete));
        action('confirm-delete', words.delete, () => { cloudPrompt = null; cloud.remove(game); });
        action('cancel', w().cancel, () => { cloudPrompt = null; renderCloud(); });
      } else if (conflict !== undefined) {
        if (conflict?.data) {
          const table = differences(profile(), conflict.data, words);
          if (table) panel.append(table);
          action('export-cloud', words.exportCloud, () => cloudCopy(game, conflict.data), busy);
        }
        action('keep-device', conflict?.data ? words.keepDevice : words.uploadAgain, () => cloud.resolve(game, 'device'), busy);
        action('use-cloud', conflict?.data ? words.useCloud : words.deviceOnly, () => cloud.resolve(game, 'cloud'), busy);
      } else {
        if (!enabled && !view.deletePending) {
          panel.append(node('p', 'cpHint', words.purpose));
          action('enable', words.enable, () => cloud.enable(game), busy || !writable || status === 'repaired');
        } else if (enabled) {
          action('retry', words.retry, () => cloud.run(game), busy);
          action('pause', words.pause, () => cloud.pause(game), busy);
        }
        if (view.canDelete) action('delete', words.delete, () => { cloudPrompt = 'delete'; renderCloud(); }, busy);

      }
      show();
    }
    function render() {
      updateScope();
      goalView=null;
      smartImport?.stop(); stockImport?.stop(); stockImport = null;
      fileRequest++; pending = null; readingFile = pickingFile = false;
      const words = w(), gameForFields = data.version, p = profile(), section = node('section', 'cpPanel');
      const editField = (change, readField, redraw = renderResult) => editLocally(() => {
        if (!writable) return;
        let refreshed = false;
        if (deviceStorage.accountScoped) {
          const latest = CityProfile.load(storage, meta);
          const displayed = data.profiles[gameForFields];
          const received = latest.data.profiles[gameForFields];
          // Reapply only this edit when the fields it depends on haven't changed.
          if (latest.raw !== currentRaw && latest.raw !== null && latest.writable &&
              latest.data.version === gameForFields && readField(displayed) === readField(received)) {
            load(latest);
            refreshed = true;
          }
        }
        change(data.profiles[gameForFields]);
        if (!save()) return;
        if (!refreshed) { redraw(); return; }

        const active = document.activeElement;
        const stock = active?.dataset?.cityStock;
        const start = active?.selectionStart, end = active?.selectionEnd;
        const field = active?.dataset?.cityField;
        render();
        const replacement = stock !== undefined ? root.querySelector('[data-city-stock="' + stock + '"]') :
          field !== undefined ? root.querySelector('[data-city-field="' + field + '"]') : null;
        replacement?.focus({preventScroll: true});
        if (Number.isInteger(start) && Number.isInteger(end)) replacement?.setSelectionRange?.(start, end);
      });
      const hero = node('div', 'cpHero');
      hero.append(node('h2', '', words.title));
      const description = guestNotice() || (p.levels.main === null ? words.lead : '');
      if (description) hero.append(node('p', '', description));
      section.append(hero);
      if (cloudRequest && !cloud && verification.candidate && (!verification.status || verification.status === 'checking')) {
        cloudSlot = node('div', 'cpCloudSlot');
        section.append(cloudSlot);
        renderCloud();
        root.replaceChildren(section);
        return;
      }
      saveLabel = node('p', 'cpStatus'); saveLabel.setAttribute('role', 'status'); section.append(saveLabel); labelStatus();
      recoverySlot = node('div'); section.append(recoverySlot); recovery(recoverySlot);
      if (cloudRequest) {
        cloudSlot = node('div', 'cpCloudSlot');
        section.append(cloudSlot);
        renderCloud();
      }
      const jumps = node('nav', 'cpJump');
      jumps.setAttribute('aria-label', words.title);
      hero.append(jumps);
      const addJump = (key, label, destination, beforeJump) => {
        destination.tabIndex = -1;
        destination.dataset.cityJumpTarget = key;
        const jump = button(label, () => {
          beforeJump?.();
          destination.focus({preventScroll: true});
          destination.scrollIntoView({block: 'start', behavior: 'instant'});
        });
        jump.dataset.cityJump = key;
        jumps.append(jump);
      };
      const hall = node('div', 'cpFields');
      const hallAndTarget = current => current.levels.main + ':' + current.target;
      select(hall, words.hall, 'main', [[null, words.unknown], ...Array.from({length: meta.main.max}, (_, i) => [i + 1, fmt(i + 1)])], p.levels.main,
        value => editField(current => CityProfile.setLevel(current, 'main', value, meta), hallAndTarget, render));
      const min = p.levels.main || 1;
      select(hall, words.target, 'target', Array.from({length: meta.main.max - min + 1}, (_, i) => [min + i, fmt(min + i)]), p.target,
        value => editField(current => { current.target = Math.max(current.levels.main || 1, value); }, hallAndTarget));
      if (deviceStorage.sessionOnly) HubGuestNotice.describe(hall, guestNotice(), 'guestCityHall');
      section.append(hall);
      addJump('plan', words.result, hall);
      result = node('div', 'cpResult'); section.append(result); renderResult();
      if(goals&&globalThis.AOZCityGoalsUI) {
        const host=node('section');host.dataset.cityGoals='';
        section.append(host);
        goalView=AOZCityGoalsUI.mount(host,{...goals,guestNotice:guestNotice(),snapshot:goalsSnapshot,get:getGoals,change:changeGoals});
      }
      const buildings = node('details', 'cpBuildings'); buildings.open = p.levels.main === null;
      buildings.append(node('summary', '', words.levels), node('p', 'cpHint', words.levelsHint));
      const fields = node('div', 'cpFields');
      for (const k of Object.keys(meta).filter(k => k !== 'main')) {
        const opts = [[null, words.unknown], [0, words.notBuilt], ...Array.from({length: meta[k].max}, (_, i) => i + 1).filter(n => k !== 'workshop' || n >= 13).map(n => [n, fmt(n)])];
        select(fields, buildingName(k), k, opts, p.levels[k], value => editField(current => CityProfile.setLevel(current, k, value, meta), current => current.levels[k]));
      }
      if (deviceStorage.sessionOnly) HubGuestNotice.describe(fields, guestNotice(), 'guestCityLevels');
      buildings.append(fields); section.append(buildings);
      const resources = node('details', 'cpStock'); resources.open = true;
      resources.append(node('summary', '', words.stock), node('p', 'cpHint', words.stockHint));
      const inputs = node('div', 'cpFields');
      resourceNames().forEach((name, i) => {
        const label = node('label', 'cpField', name), input = node('input');
        input.type = 'text'; input.inputMode = 'numeric'; input.maxLength = 24; input.placeholder = '—'; input.value = p.stock[i];
        input.dataset.cityStock = String(i);
        const error = node('small', 'warn'); error.id = 'cityStockError' + i; error.hidden = true;
        input.setAttribute('aria-describedby', error.id);
        input.oninput = () => {
          const value = CityProfile.normalizeStock(input.value);
          input.setCustomValidity(value === null ? w().invalidStock : '');
          input.setAttribute('aria-invalid', String(value === null));
          error.hidden = value !== null; error.textContent = value === null ? w().invalidStock : '';
          if (value === null) return;
          editField(current => { current.stock[i] = value; }, current => current.stock[i]);
        };
        label.append(input, error); inputs.append(label);
      });
      if (deviceStorage.sessionOnly) HubGuestNotice.describe(inputs, guestNotice(), 'guestCityStock');
      resources.append(inputs); section.append(resources);
      addJump('stock', words.stock, resources.firstElementChild || resources, () => { resources.open = true; });
      const provisions = typeof CityStockUI === 'undefined' || typeof CityStockUI.overview !== 'function' ? null : CityStockUI.overview({
        node,lang:stockLocale(),fmt,game:gameForFields,storage
      });
      if (provisions) section.append(provisions.element);
      if (typeof CityImportUI !== 'undefined') {
        smartImport = CityImportUI.install({node, button, guestNotice:guestNotice(), lang: lang(), fmt, stamp, game: data.version, profile, revealFeedback,
          canWrite: () => writable, commit: (action, changes) => editLocally(() => {
            if (root.hidden || data.version !== gameForFields) return 'changed';
            return commitDetails(action, changes);
          })});
        section.append(smartImport.element);
        const heading = smartImport.element.querySelector('h3');
        addJump('attributes', heading.textContent, heading);
      }
      if (typeof CityStockUI !== 'undefined') {
        const scope = storage;
        const id = accountId;
        stockImport = CityStockUI.install({node,button,guestNotice:guestNotice(),lang:stockLocale(),fmt,game:gameForFields,storage:scope,names:resourceNames(),revealFeedback,
          current:()=>!root.hidden && scope===storage && id===accountId && gameForFields===data.version,
          onSave:()=>{renderResult(); provisions?.refresh();}});
        section.append(stockImport.element);
        const heading = stockImport.element.querySelector('h3');
        addJump('inventory', heading.textContent, heading);
      }
      const backup = node('details', 'cpTransfer'); backup.append(node('summary', '', words.backup));
      const actions = node('div', 'cpActions'), file = node('input');
      file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
      let pickerSnapshot, pickerRequest;
      file.onchange = () => {
        const selected = file.files[0]; file.value = ''; pickingFile = false;
        const request = selected && pickerRequest === fileRequest ? importFile(selected, pickerSnapshot) : undefined;
        pickerSnapshot = null; return request;
      };
      file.oncancel = () => { pickingFile = false; pickerSnapshot = null; };
      const openPicker = () => {
        backup.open = true;
        discardTransfer();
        if (!importDestination()) { transferWarning(recoveryWords()[3]); return; }
        pickerSnapshot = importSnapshot();
        if (!pickerSnapshot) { staleTransfer(); return; }
        pickerRequest = fileRequest; pickingFile = true;
        file.click();
      };
      const restoreFile = button(recoveryWords()[0], openPicker);
      restoreFile.dataset.cityJsonRestore = '';
      // Keep a visible way to recover without making the rest of the backup history take up screen space.
      section.append(restoreFile);
      actions.append(button(words.export, download), button(words.showCopy, showText));
      transfer = node('div', 'cpImport'); message = node('p', 'cpHint'); message.setAttribute('role', 'status');
      if (deviceStorage.accountScoped) {
        backup.append(node('p', 'cpHint', cityAccountImportHint[stockLocale()] || cityAccountImportHint.en));
      }
      backup.append(actions, file);
      // Every kept copy (newest first) can be restored after confirmation or downloaded.
      CityProfile.backups(storage).forEach((item, i) => {
        const line = node('p', 'cpHint', words.previous + ' '), when = node('bdi', '', stamp(item.at)), row = node('div', 'cpActions');
        line.append(when); row.dataset.cityBackup = String(i);
        row.append(button(words.restorePrevious, () => restorePrevious(item)), button(words.downloadPrevious, () => offer(item.raw, fileName('previous-'))));
        backup.append(line, row);
      });
      backup.append(transfer, message); section.append(backup);
      root.replaceChildren(section);
    }
    function activate(all = false, reconnect = false) {
      if (updateScope()) render();
      if (root.hidden || document.hidden) return;
      if (!cloud) {
        verify(reconnect && ['unverifiedOffline', 'unverifiedError'].includes(verification.status));
        return;
      }
      for (const game of all ? CityProfile.games : [data.version]) cloud.schedule(game, false, reconnect);
    }
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => {
        if (root.hidden) {
          smartImport?.cancel(); stockImport?.stop();
          if (transfer) discardTransfer();
          if (cloudPrompt) { cloudPrompt = null; renderCloud(); }
        } else if (cloudRequest) activate();
      }).observe(root, {attributes: true, attributeFilter: ['hidden']});
    }
    if (cloudRequest) {
      window.addEventListener('online', () => activate(true, true));
      window.addEventListener('focus', () => activate(true, navigator.onLine !== false));
      document.addEventListener('visibilitychange', () => activate(true));
      window.addEventListener('storage', event => {
        if (!storage.contains?.(event.key)) return;
        if (updateScope()) { render(); activate(); return; }
        const profileKey = CityProfile.storageKey + ':telegram:' + accountId;
        if (event.key === profileKey && currentRaw !== event.newValue && canReceiveCloud()) {
          editLocally(() => {
            if (currentRaw && currentRaw === event.oldValue) CityProfile.keepBackup(storage, currentRaw, 'sync');
            if (currentRaw !== storage.getItem(CityProfile.storageKey) && canReceiveCloud()) { load(); render(); }
          });
        }
        renderCloud();
      });
    }
    render();
    // Keep the player's previously selected storage slot. Calculations use the shared game table.
    function recruitmentSnapshot() {
      if (updateScope()) render();
      if (!writable || status === 'saveError' ||
          (verification?.candidate && !verification.accountId)) return null;
      const game = data.version, p = profile();
      const effective = typeof CityStockUI !== 'undefined'
        ? CityStockUI.effective(storage, game, p.stock) : {values:p.stock, approximate:[]};
      let inventory = {};
      try { inventory = typeof CityStockUI !== 'undefined' ? CityStockUI.read(storage,data.version) : {}; } catch {}
      const stats = p.systems?.details?.stats || {};
      const speed = key => stats[key]?.unit === 'percent' ? Number(stats[key].value) : null;
      const stock = {}, approximate = {};
      ['food','oil','steel','minerals','uranium','badges'].forEach((key,i)=>{
        if (effective.values[i] !== '') {
          stock[key] = Number(effective.values[i]);
          approximate[key] = Boolean(effective.approximate[i]);
        }
      });
      const speedups = {};
      for (const key of ['recruitment','universal']) if (inventory[key]) {
        speedups[key] = {n:inventory[key].n,approx:inventory[key].approx};
      }
      return {stock,approximate,speedups,ordinarySpeed:speed('training.speed'),
        biochemicalSpeed:speed('biochemical.trainingSpeed')};
    }
    function getGoals(){return profile().systems?.goalQueue ?? null;}
    function goalsSnapshot(){
      const snap=recruitmentSnapshot();if(!snap)return null;
      const p=profile(),stats=p.systems?.details?.stats||{};
      const known=Object.fromEntries(Object.entries(p.levels).filter(([,v])=>v!==null));
      const levelState=CityProfile.estimate(p,meta,table,engines);
      const levels=levelState.state==='ready'?levelState.current:known;
      if(levelState.state==='invalidLevels')levels.main=null;
      let construction;
      try{construction=CityStockUI.read(storage,data.version).construction}catch{}
      return {...snap,levels,unknownLevels:Object.keys(p.levels).filter(k=>p.levels[k]===null),
        buildSpeed:stats['construction.speed']?.unit==='percent'?Number(stats['construction.speed'].value):null,
        recruitSpeed:snap.ordinarySpeed,bioSpeed:snap.biochemicalSpeed,
        speedups:construction?{...snap.speedups,construction:{n:construction.n,approx:construction.approx}}:snap.speedups};
    }
    function changeGoals(command){
      if(!globalThis.AOZCityGoals||!goalsSnapshot())return false;
      try{
        if (storage.getItem(CityProfile.storageKey)!==currentRaw){load();render();return false;}
        const fresh=AOZCityGoals.edit(getGoals(),command);if(!fresh)return false;
        const prior=data, game=prior.version, next=JSON.parse(JSON.stringify(prior)), p=next.profiles[game];
        p.systems??={};p.systems.goalQueue=fresh;
        // Refuse a write if the City profile sanitizer would drop or move the plan.
        const roundtrip=CityProfile.parse(CityProfile.serialize(next,meta),meta);
        if(JSON.stringify(roundtrip?.profiles?.[game]?.systems?.goalQueue)!==JSON.stringify(fresh))return false;
        data=next;const before=currentRaw;
        if(!save({ifCurrent:before})){if(currentRaw===before)data=prior;render();return false;}
        return true;
      }catch{return false;}
    }
    return Object.freeze({render,recruitmentSnapshot,changeGoals,gameVersion:()=>data?.version});
  }
  return Object.freeze({install});
})();
