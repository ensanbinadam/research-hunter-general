(function () {
  'use strict';
  window.HunterDirectUI = function (hooks) {
    const { C, $, node, getState, changed, scheduleSave, toast, copy, showDialog, closeDialog, commitChanges, download, openImport, route } = hooks;
    const button = (text, action, cls = 'button ghost small') => { const b = node('button', cls, text); b.type = 'button'; b.addEventListener('click', action); return b; };
    const field = (holder, id, label, tag = 'input', max = null) => {
      const wrap = node('div', 'field'), el = node(tag); el.id = id;
      const l = node('label', '', label); l.htmlFor = id; wrap.append(l, el); holder.append(wrap);
      if (tag === 'input') el.type = 'text'; if (tag !== 'select') { el.dir = 'auto'; if (max) el.maxLength = max; }
      return el;
    };
    const choices = (el, entries) => el.replaceChildren(...entries.map(([value, label]) => { const o = node('option', '', label); o.value = value; return o; }));
    const error = (el, message = '') => { el.textContent = message; el.hidden = !message; };
    const panel = $('directSearchPanel'), actions = node('div', 'actions direct-actions');
    const convert = button('تحويل إلى تصنيف', openConversion); convert.id = 'convertDirectTerms'; actions.append(convert); panel.append(actions);
    const details = node('details', 'direct-prompt-tools'); details.id = 'directPromptTools';
    const summary = node('summary', '', '✨ مولّد برومبت البحث المباشر'); details.append(summary); actions.before(details);
    const body = node('div', 'direct-prompt-body'), form = node('form'); form.id = 'directPromptForm'; details.append(body); body.append(form);
    form.append(node('p', 'body-copy', 'حدّد الموضوع ثم ولّد البرومبت وانسخه إلى أداة الذكاء. انسخ الإجابة من داخل الكتلة النصية والصقها في حقل البحث المباشر أعلاه، ثم اختر المنصة وجهّز الجولات.'));
    const grid = node('div', 'form-grid'); form.append(grid);
    const topic = field(grid, 'directPromptTopic', 'موضوع البحث *', 'input', 300); topic.required = true;
    const language = field(grid, 'directPromptLanguage', 'لغة المصطلحات', 'select'); choices(language, [['ar', 'العربية'], ['en', 'الإنجليزية'], ['both', 'العربية والإنجليزية'], ['multi', 'لغات متعددة بحسب الموضوع'], ['custom', 'لغة مخصصة']]);
    const customLanguage = field(grid, 'directPromptCustomLanguage', 'اللغة المخصصة', 'input', 100);
    const count = field(grid, 'directPromptCount', 'العدد الإجمالي المستهدف', 'select'); choices(count, [...['25', '50', '75', '100', '150', '200', '300', '500'].map(x => [x, x]), ['custom', 'عدد مخصص']]);
    const customCount = field(grid, 'directPromptCustomCount', 'عدد مخصص (1–2000)', 'input', 10); customCount.inputMode = 'numeric';
    const kind = field(grid, 'directPromptKind', 'نوع المصطلحات', 'select'); choices(kind, [['phrases', 'عبارات بحث فقط'], ['hashtags', 'هاشتاقات فقط'], ['both', 'عبارات وهاشتاقات معًا']]);
    const platform = field(grid, 'directPromptPlatform', 'المنصة المستهدفة في البرومبت', 'select'); choices(platform, [['all', 'جميع المنصات'], ['x', 'X'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['google', 'Google']]);
    const strategy = field(grid, 'directPromptStrategy', 'استراتيجية إعداد المصطلحات', 'select'); choices(strategy, [['generate', 'توليد مصطلحات جديدة'], ['collect', 'تجميع المتداول من المصادر المتاحة'], ['both', 'الجمع والتوليد معًا']]);
    const extra = field(form, 'directPromptDetails', 'تفاصيل اختيارية: الهدف والنطاق والفترة والجمهور', 'textarea', 6000); extra.rows = 3;
    const exclude = field(form, 'directPromptExclude', 'موضوعات مستبعدة (اختياري)', 'textarea', 2000); exclude.rows = 2;
    form.append(node('p', 'micro-note', 'العدد إجمالي المصطلحات كلها. اختيار المنصة هنا يخص البرومبت فقط. لا يُرسل أي محتوى تلقائيًا إلى خدمة خارجية.'));
    const promptError = node('p', 'inline-error'); promptError.id = 'directPromptError'; promptError.setAttribute('role', 'alert'); promptError.hidden = true; form.append(promptError);
    const generate = button('توليد البرومبت', generatePrompt, 'button primary'); generate.id = 'generateDirectPrompt';
    const formActions = node('div', 'actions'); formActions.append(generate, button('إعادة الضبط', () => { getState().directPromptDraft = C.defaultDirectPromptDraft(); syncDraft(); scheduleSave(); toast('أُعيد ضبط مولّد البرومبت فقط. بقي نص البحث والمكتبة.'); })); form.append(formActions);
    const output = field(body, 'directPromptOutput', 'البرومبت — قابل للتحرير والنسخ', 'textarea', 25000); output.rows = 10;
    const status = node('p', 'micro-note'); status.id = 'directPromptStatus'; status.setAttribute('role', 'status'); body.append(status);
    const copyPrompt = button('نسخ البرومبت', () => { if (!promptIsCurrent()) return toast('حدّث البرومبت من مدخلاتك الحالية أولًا.'); copy(output.value); }); copyPrompt.id = 'copyDirectPrompt';
    const chat = node('a', 'button ghost small', 'فتح ChatGPT'); chat.href = 'https://chatgpt.com/'; chat.target = '_blank'; chat.rel = 'noopener noreferrer';
    const outputActions = node('div', 'actions'); outputActions.append(copyPrompt, chat, button('طيّ المولّد', () => { details.open = false; summary.focus(); })); body.append(outputActions);
    const inputs = { topic, language, customLanguage, count, customCount, kind, platform, strategy, details: extra, exclude };
    const draft = () => getState().directPromptDraft || (getState().directPromptDraft = C.defaultDirectPromptDraft());
    const promptIsCurrent = () => !!draft().prompt.trim() && draft().generatedFor === C.directPromptSignature(draft());
    function updateDraftStatus() {
      customLanguage.parentElement.hidden = language.value !== 'custom'; customLanguage.required = language.value === 'custom';
      customCount.parentElement.hidden = count.value !== 'custom'; customCount.required = count.value === 'custom';
      generate.disabled = !topic.value.trim(); copyPrompt.disabled = !promptIsCurrent();
      status.textContent = !draft().prompt ? 'ولّد البرومبت بعد تحديد الموضوع.' : promptIsCurrent() ? 'البرومبت مطابق للمدخلات الحالية؛ يمكنك تحريره ونسخه.' : 'تغيّرت المدخلات؛ اضغط «توليد البرومبت» لتحديثه قبل النسخ.';
    }
    function syncDraft() { const d = draft(); for (const [name, el] of Object.entries(inputs)) el.value = d[name]; output.value = d.prompt; error(promptError); updateDraftStatus(); }
    function generatePrompt() {
      try { const d = draft(); d.prompt = C.buildDirectSearchPrompt(d); d.generatedFor = C.directPromptSignature(d); output.value = d.prompt; error(promptError); updateDraftStatus(); scheduleSave(); }
      catch (e) { error(promptError, e.message); }
    }
    for (const [name, el] of Object.entries(inputs)) el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => { draft()[name] = el.value; error(promptError); updateDraftStatus(); scheduleSave(); });
    output.addEventListener('input', () => { draft().prompt = output.value; updateDraftStatus(); scheduleSave(); });
    form.addEventListener('submit', e => { e.preventDefault(); generatePrompt(); });

    function dialog(id, title) {
      const d = node('dialog', 'wide-dialog'); d.id = id; d.setAttribute('aria-labelledby', id + 'Title');
      const h = node('div', 'dialog-head'), heading = node('h2', '', title); heading.id = id + 'Title';
      const close = button('×', () => closeDialog(id), 'close-button'); close.setAttribute('aria-label', 'إغلاق ' + title); h.append(heading, close);
      const content = node('div', 'dialog-body'); d.append(h, content); document.body.append(d);
      d.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) document.body.classList.remove('dialog-open'); convert.focus(); });
      return { d, content };
    }
    const conversion = dialog('directConversionDialog', 'تحويل البحث المباشر إلى تصنيفات');
    const stats = node('p', 'body-copy'); stats.id = 'conversionStats'; conversion.content.append(stats);
    const controls = node('div', 'actions'), all = button('تحديد الكل', () => { rows.forEach(r => { r.selected = true; }); invalidate(); renderRows(); }), none = button('إلغاء تحديد الكل', () => { rows.forEach(r => { r.selected = false; }); invalidate(); renderRows(); }); controls.append(all, none); conversion.content.append(controls);
    const holder = node('div', 'conversion-rows'); holder.id = 'conversionRows'; conversion.content.append(holder);
    const pager = node('div', 'actions'), prev = button('المصطلحات السابقة', () => { page--; renderRows(); }), pageLabel = node('span'), next = button('المصطلحات التالية', () => { page++; renderRows(); }); pager.append(prev, pageLabel, next); conversion.content.append(pager);
    const destination = field(conversion.content, 'conversionDestination', 'وجهة التحويل', 'select'); choices(destination, [['new', 'إنشاء تصنيف جديد'], ['existing', 'الإضافة إلى تصنيف موجود']]);
    const title = field(conversion.content, 'conversionTitle', 'اسم التصنيف الجديد *', 'input', 65);
    const description = field(conversion.content, 'conversionDescription', 'وصف التصنيف', 'input', 160);
    const findCategory = field(conversion.content, 'conversionFindCategory', 'ابحث في التصنيفات الموجودة', 'input', 65);
    const target = field(conversion.content, 'conversionTarget', 'التصنيف الموجود', 'select');
    const organization = field(conversion.content, 'conversionOrganization', 'تنظيم المصطلحات', 'select'); choices(organization, [['one', 'حفظ الكل في تصنيف واحد'], ['type', 'فصل العبارات عن الهاشتاقات'], ['language', 'الفصل بحسب الحروف العربية واللاتينية وغيرها'], ['manual', 'مجموعات أسميها يدويًا لكل مصطلح']]);
    conversion.content.append(node('p', 'micro-note', 'المكتبة مسطّحة: ينتج الفصل تصنيفات مستقلة. فرز اللغة تقريبي بحسب الحروف فقط، وليس تحليلًا دلاليًا. تحرير المعاينة وحذف مصطلحاتها لا يغيّران النص الأصلي. لا يُحفظ شيء قبل المعاينة والتأكيد.'));
    const conversionError = node('p', 'inline-error'); conversionError.id = 'conversionError'; conversionError.setAttribute('role', 'alert'); conversionError.hidden = true; conversion.content.append(conversionError);
    const preview = node('div', 'conversion-preview'); preview.id = 'conversionPreview'; conversion.content.append(preview);
    const previewBtn = button('معاينة التصنيفات قبل الحفظ', previewConversion, 'button primary'); previewBtn.id = 'previewDirectConversion';
    const saveBtn = button('تأكيد حفظ التصنيفات', saveConversion, 'button primary'); saveBtn.id = 'saveDirectConversion'; saveBtn.disabled = true;
    const classificationBtn = button('توليد برومبت لتصنيف المصطلحات', () => {
      try { semantic.value = C.buildTermClassificationPrompt(rows.filter(r => r.selected && !C.conversionTermIssue(r.term)).map(r => r.term.trim()), draft().topic); semanticBox.hidden = false; semantic.focus(); }
      catch (e) { error(conversionError, e.message); }
    }); classificationBtn.id = 'classifyDirectTerms';
    const conversionActions = node('div', 'actions'); conversionActions.append(previewBtn, saveBtn, classificationBtn, button('إلغاء', () => closeDialog(conversion.d.id))); conversion.content.append(conversionActions);
    const semanticBox = node('div'); semanticBox.hidden = true; conversion.content.append(semanticBox);
    semanticBox.append(node('p', 'body-copy', 'انسخ هذا البرومبت إلى أداة الذكاء. احفظ كتلة JSON الناتجة كملف ثم استخدم استيراد ودمج المكتبة الحالي لمراجعتها؛ لا تُضاف النتائج تلقائيًا.'));
    const semantic = field(semanticBox, 'directClassificationPrompt', 'برومبت تنظيم المصطلحات المحددة', 'textarea', 180000); semantic.rows = 10;
    const semanticActions = node('div', 'actions'); semanticActions.append(button('نسخ برومبت التصنيف', () => copy(semantic.value)), button('استيراد ودمج بالطريقة الحالية', () => { closeDialog(conversion.d.id); openImport(); })); semanticBox.append(semanticActions);
    const post = node('div'); post.id = 'conversionResult'; post.hidden = true; conversion.content.append(post);
    let rows = [], originalInfo = null, originalRows = 0, page = 0, prepared = null, preparedBase = '', savedTargets = [];
    function invalidate() { prepared = null; saveBtn.disabled = true; preview.replaceChildren(); post.hidden = true; semanticBox.hidden = true; updateStats(); }
    function updateStats() {
      const selected = rows.filter(r => r.selected), phrases = rows.filter(r => !r.term.startsWith('#')).length;
      stats.textContent = `الإجمالي الأصلي ${originalInfo?.total || 0} · المعاينة ${rows.length} · عبارات ${phrases} · هاشتاقات ${rows.length - phrases} · مكرر أصلي ${originalInfo?.duplicates || 0} · محدد ${selected.length} · غير صالح ${selected.filter(r => C.conversionTermIssue(r.term)).length}`;
    }
    function renderRows() {
      page = Math.max(0, Math.min(page, Math.ceil(rows.length / 50) - 1)); const items = rows.slice(page * 50, page * 50 + 50); const fragment = document.createDocumentFragment();
      for (const row of items) {
        const wrap = node('div', 'conversion-term'), check = node('input'); check.type = 'checkbox'; check.checked = row.selected; check.setAttribute('aria-label', 'اختيار ' + row.term);
        const term = node('input'); term.type = 'text'; term.value = row.term; term.maxLength = 500; term.dir = 'auto'; term.setAttribute('aria-label', 'تحرير المصطلح ' + row.term);
        const issue = node('small', 'inline-error', C.conversionTermIssue(row.term)); issue.hidden = !issue.textContent;
        const group = node('input'); group.type = 'text'; group.value = row.group; group.maxLength = 40; group.dir = 'auto'; group.placeholder = 'اسم المجموعة'; group.setAttribute('aria-label', 'مجموعة ' + row.term); group.hidden = destination.value !== 'new' || organization.value !== 'manual';
        check.addEventListener('change', () => { row.selected = check.checked; invalidate(); });
        term.addEventListener('input', () => { row.term = term.value; issue.textContent = C.conversionTermIssue(row.term); issue.hidden = !issue.textContent; invalidate(); });
        group.addEventListener('input', () => { row.group = group.value; invalidate(); });
        const remove = button('حذف من المعاينة', () => { rows = rows.filter(r => r !== row); invalidate(); renderRows(); }, 'text-button danger-text');
        wrap.append(check, term, group, remove, issue); fragment.append(wrap);
      }
      holder.replaceChildren(fragment); prev.disabled = page <= 0; next.disabled = (page + 1) * 50 >= rows.length; pageLabel.textContent = rows.length ? `${page + 1} / ${Math.ceil(rows.length / 50)}` : 'لا توجد مصطلحات'; updateStats();
    }
    function renderTargets() {
      const current = target.value, available = getState().categories.filter(c => C.key(c.title).includes(C.key(findCategory.value)));
      choices(target, [['', 'اختر تصنيفًا موجودًا'], ...available.map(c => [c.id, c.title])]); target.value = available.some(c => c.id === current) ? current : '';
    }
    function syncDestination() {
      const existing = destination.value === 'existing'; title.parentElement.hidden = description.parentElement.hidden = organization.parentElement.hidden = existing;
      findCategory.parentElement.hidden = target.parentElement.hidden = !existing; invalidate(); renderRows();
    }
    function openConversion() {
      try {
        originalInfo = C.inspectDirectConversion(getState().directTerms || ''); if (!originalInfo.valid) throw Error('اكتب مصطلحًا صالحًا واحدًا على الأقل للتحويل.');
        rows = originalInfo.rows; originalRows = rows.length; page = 0; destination.value = 'new'; organization.value = 'one'; title.value = C.sliceSafe(draft().topic.trim(), 65); description.value = ''; findCategory.value = ''; savedTargets = []; renderTargets(); error(conversionError); syncDestination(); showDialog(conversion.d.id);
      } catch (e) { toast(e.message); }
    }
    function previewConversion() {
      try {
        const state = getState(); prepared = C.previewDirectConversion(state.categories, rows, { destination: destination.value, organization: destination.value === 'existing' ? 'one' : organization.value, title: title.value, description: description.value, targetId: target.value }); preparedBase = JSON.stringify(state.categories);
        preview.replaceChildren(node('h3', '', 'راجع الإضافة قبل التأكيد'), node('p', '', `جديد ${prepared.added} · موجود مسبقًا ${prepared.existing} · مكرر في المعاينة ${prepared.duplicates} · مكرر أصلي ${originalInfo.duplicates} · غير صالح سيُستبعد ${prepared.invalid.length} · غير محدد أو محذوف ${prepared.excluded + originalRows - rows.length}${prepared.renamed ? ` · تعارض أسماء: مُيّز ${prepared.renamed} اسم برقم` : ''}`));
        for (const t of prepared.targets) {
          const box = node('details', 'conversion-target-preview'); box.open = true; const heading = node('summary', '', `${t.title} · ${t.addedTerms.length} جديد · ${t.existingTerms.length} موجود`); const list = node('ul'); for (const term of t.terms) { const li = node('li'), bdi = node('bdi', '', term); li.append(bdi); list.append(li); } box.append(heading, list); preview.append(box);
        }
        for (const item of prepared.invalid) preview.append(node('p', 'inline-error', `${item.term}: ${item.issue}`));
        error(conversionError); saveBtn.disabled = false;
      } catch (e) { prepared = null; saveBtn.disabled = true; error(conversionError, e.message); }
    }
    function saveConversion() {
      if (!prepared) return;
      try {
        if (JSON.stringify(getState().categories) !== preparedBase) throw Error('تغيّرت المكتبة؛ أعد المعاينة قبل الحفظ.');
        const result = prepared; commitChanges({ categories: result.categories }); savedTargets = result.targetIds; prepared = null; saveBtn.disabled = true; post.hidden = false;
        const message = `حُفظ ${result.targets.length} تصنيفًا · أضيف ${result.added} مصطلحًا · تكرارات متجاهلة ${result.existing + result.duplicates + originalInfo.duplicates} · مستبعد أو غير محدد ${result.invalid.length + result.excluded + originalRows - rows.length}. بقي نص البحث المباشر.`;
        post.replaceChildren(node('p', 'body-copy', message));
        const nextActions = node('div', 'actions'); nextActions.append(button('البقاء في البحث المباشر', () => closeDialog(conversion.d.id)), button('الانتقال إلى التصنيف المحفوظ', () => { closeDialog(conversion.d.id); $('libraryFilter').value = savedTargets.length === 1 ? getState().categories.find(c => c.id === savedTargets[0]).title : ''; location.hash = 'library'; route(); changed(); }), button('بدء البحث بالتصنيف المحفوظ', () => { const state = getState(); state.inputMode = 'categories'; state.selected = [...savedTargets]; closeDialog(conversion.d.id); location.hash = 'search'; route(); changed('اختيرت التصنيفات المحفوظة؛ جهّز الجولات لتطبيقها.'); }), button('تصدير التصنيف المحفوظ', () => { try { download(C.categoryArchive(getState().categories, savedTargets), 'research-hunter-categories.json'); } catch (e) { toast(e.message); } })); post.append(nextActions); changed(message);
      } catch (e) { error(conversionError, e.message); }
    }
    destination.addEventListener('change', syncDestination); organization.addEventListener('change', () => { invalidate(); renderRows(); });
    for (const el of [title, description]) el.addEventListener('input', invalidate);
    findCategory.addEventListener('input', () => { renderTargets(); invalidate(); }); target.addEventListener('change', invalidate);
    const reverse = dialog('categoryToDirectDialog', 'نسخ إلى البحث المباشر');
    const reverseText = node('p', 'body-copy'), reverseActions = node('div', 'actions'); reverse.content.append(reverseText, reverseActions);
    function copyCategory(categoryId) {
      const c = getState().categories.find(c => c.id === categoryId); if (!c) return;
      const incoming = C.activeTerms(c);
      const transfer = mode => { try { const text = C.prepareDirectTransfer(getState().directTerms || '', incoming, mode); commitChanges({ inputMode: 'direct', directTerms: text }); closeDialog(reverse.d.id); location.hash = 'search'; route(); changed('نُسخت مصطلحات التصنيف الفعّالة؛ بقي التصنيف الأصلي. جهّز الجولات عند الاستعداد.'); } catch (e) { toast(e.message); } };
      if (!(getState().directTerms || '').trim()) return transfer('replace');
      reverseText.textContent = `لدى البحث المباشر نص محفوظ. كيف تريد نقل ${incoming.length} مصطلحًا فعّالًا من «${c.title}»؟ المصطلحات المستبعدة بمراجعتك لا تُنقل.`;
      reverseActions.replaceChildren(button('دمج مع إزالة التكرار', () => transfer('merge'), 'button primary'), button('استبدال محتويات البحث المباشر', () => transfer('replace')), button('إلغاء', () => closeDialog(reverse.d.id))); showDialog(reverse.d.id);
    }
    let lastDraft = null;
    function refresh() { if (lastDraft !== getState().directPromptDraft) { lastDraft = getState().directPromptDraft; syncDraft(); } try { const terms = C.collectSearchTerms({ inputMode: 'direct', directTerms: getState().directTerms || '' }).terms; convert.disabled = !terms.some(t => !C.conversionTermIssue(t)); } catch { convert.disabled = true; } }
    syncDraft(); refresh();
    return { refresh, copyCategory };
  };
})();
