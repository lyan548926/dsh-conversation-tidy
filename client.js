window.__ModuleLoader__.load({
  id: 'dsh-conversation-tidy',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'conversation-tidy'
    const PANEL_ID = 'conversation-tidy'
    const ROUTE = '/api/conversation-tidy'

    const CSS = `
.ct-root { box-sizing: border-box; height: 100%; min-height: 0; overflow: auto; padding: calc(24px + var(--dsh-frame-top-clearance, 0px)) 0 40px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.5; }
.ct-shell { width: 100%; max-width: 1000px; margin: 0 auto; padding: 0 24px; box-sizing: border-box; }
.ct-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.ct-head-copy { min-width: 0; }
.ct-title { margin: 0; font-size: 22px; line-height: 1.3; font-weight: 650; letter-spacing: 0; }
.ct-sub { margin: 6px 0 0; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 13px; line-height: 1.6; }
.ct-head-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.ct-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 30px; padding: 0 11px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 8px; background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1f2328); font: inherit; font-size: 12.5px; line-height: 1; cursor: pointer; transition: background-color .12s ease, border-color .12s ease, color .12s ease; }
.ct-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2, #f5f6f8); border-color: var(--dsw-alias-border-l3, #d1d5db); }
.ct-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4f6ef7); outline-offset: 1px; }
.ct-btn:disabled { opacity: .45; cursor: default; }
.ct-btn-primary { background: var(--dsw-alias-button-primary-fill, #2563eb); border-color: var(--dsw-alias-button-primary-fill, #2563eb); color: var(--dsw-alias-label-primary-foreground, #fff); }
.ct-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-fill, #2563eb); border-color: var(--dsw-alias-button-primary-fill, #2563eb); filter: brightness(1.05); }
.ct-btn-ghost { background: transparent; }
.ct-btn-link { border-color: transparent; background: transparent; color: var(--dsw-alias-brand-primary, #4f6ef7); padding-left: 5px; padding-right: 5px; }
.ct-btn-link:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, .04)); border-color: transparent; }
.ct-btn-danger { color: var(--dsw-alias-state-error-primary, #dc2626); }
.ct-btn-quick { min-height: 26px; padding: 0 8px; border-radius: 7px; font-size: 12px; white-space: nowrap; }
.ct-notice { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin: 10px 0; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 8px; background: var(--dsw-alias-bg-layer-2, #f5f6f8); color: var(--dsw-alias-label-primary, #1f2328); font-size: 12.5px; line-height: 1.55; }
.ct-notice-success { border-color: var(--dsw-alias-state-success-primary, #16a34a); background: var(--dsw-alias-state-success-tertiary, transparent); }
.ct-notice-warn { border-color: var(--dsw-alias-state-warn-primary, #b45309); background: var(--dsw-alias-state-warn-tertiary, transparent); }
.ct-notice-error { border-color: var(--dsw-alias-state-error-primary, #dc2626); color: var(--dsw-alias-state-error-primary, #dc2626); }
.ct-notice-close { flex: none; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; opacity: .7; padding: 0 2px; }
.ct-notice-close:hover { opacity: 1; }
.ct-confirm { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; padding: 11px 12px; border: 1px solid var(--dsw-alias-state-error-primary, #dc2626); border-radius: 10px; background: var(--dsw-alias-bg-layer-1, #fff); }
.ct-confirm-archive { border-color: var(--dsw-alias-state-warn-primary, #b45309); }
.ct-confirm-warn { border-color: var(--dsw-alias-state-warn-primary, #b45309); }
.ct-confirm-title { font-size: 13.5px; line-height: 1.5; font-weight: 600; }
.ct-confirm-text { color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12.5px; line-height: 1.6; overflow-wrap: anywhere; }
.ct-confirm-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ct-confirm-option { display: flex; align-items: flex-start; gap: 8px; padding: 8px 9px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 8px; background: var(--dsw-alias-bg-layer-2, #f5f6f8); color: var(--dsw-alias-label-primary, #1f2328); font-size: 12.5px; line-height: 1.5; cursor: pointer; }
.ct-confirm-option input { flex: none; margin: 2px 0 0; accent-color: var(--dsw-alias-state-error-primary, #dc2626); }
.ct-confirm-option-disabled { opacity: .6; cursor: default; }
.ct-confirm-path { color: var(--dsw-alias-label-secondary, #6b7280); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; }
.ct-confirm-hint { color: var(--dsw-alias-label-tertiary, #8b93a1); font-size: 11.5px; line-height: 1.55; }
.ct-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 12px 0 10px; }
.ct-search { flex: 1 1 240px; min-width: 160px; }
.ct-input { box-sizing: border-box; width: 100%; min-height: 32px; padding: 6px 9px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 8px; background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1f2328); font: inherit; font-size: 12.5px; line-height: 1.4; }
.ct-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4f6ef7); outline-offset: 1px; }
.ct-toggle { appearance: none; min-height: 28px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary, #6b7280); font: inherit; font-size: 12px; cursor: pointer; }
.ct-toggle:hover { color: var(--dsw-alias-label-primary, #1f2328); background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, .04)); }
.ct-toggle-on { color: var(--dsw-alias-label-primary, #1f2328); background: var(--dsw-alias-bg-layer-2, #f5f6f8); border-color: var(--dsw-alias-border-l3, #d1d5db); }
.ct-toggle:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4f6ef7); outline-offset: 1px; }
.ct-count { margin-left: auto; color: var(--dsw-alias-label-tertiary, #8b93a1); font-size: 12px; white-space: nowrap; }
.ct-batch { margin: 10px 0; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 10px; background: var(--dsw-alias-bg-layer-1, #fff); }
.ct-batch-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ct-batch-text { color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12.5px; }
.ct-batch-failure { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--dsw-alias-border-l2, #e5e7eb); color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.ct-batch-failure-title { color: var(--dsw-alias-label-primary, #1f2328); font-weight: 600; }
.ct-progress { height: 4px; margin-top: 8px; border-radius: 99px; background: var(--dsw-alias-bg-layer-2, #e5e7eb); overflow: hidden; }
.ct-progress-bar { height: 100%; border-radius: 99px; background: var(--dsw-alias-brand-primary, #4f6ef7); transition: width .18s ease; }
.ct-list { display: flex; flex-direction: column; gap: 10px; }
.ct-card { min-width: 0; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1, #e5e7eb); border-radius: 12px; background: var(--dsw-alias-bg-layer-1, #fff); }
.ct-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.ct-card-main { flex: 1 1 0; min-width: 0; }
.ct-card-side { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; }
.ct-card-title { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.ct-title-text { font-size: 14px; line-height: 1.5; font-weight: 600; overflow-wrap: anywhere; }
.ct-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 4px; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12px; line-height: 1.5; }
.ct-muted { color: var(--dsw-alias-label-tertiary, #8b93a1); }
.ct-chip { display: inline-flex; align-items: center; max-width: 100%; padding: 0 6px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-radius: 999px; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 11px; line-height: 18px; white-space: nowrap; }
.ct-chip-warn { color: var(--dsw-alias-state-warn-primary, #b45309); border-color: var(--dsw-alias-state-warn-primary, #b45309); }
.ct-chip-bad { color: var(--dsw-alias-state-error-primary, #dc2626); border-color: var(--dsw-alias-state-error-primary, #dc2626); }
.ct-chip-info { color: var(--dsw-alias-state-business-primary, #4f6ef7); border-color: var(--dsw-alias-state-business-primary, #4f6ef7); }
.ct-chip-muted { border-style: dashed; }
.ct-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }
.ct-form { margin-top: 8px; }
.ct-form-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.ct-form-row .ct-input { flex: 1 1 240px; }
.ct-field { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; }
.ct-label { color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12px; }
.ct-hint { color: var(--dsw-alias-label-tertiary, #8b93a1); font-size: 11.5px; line-height: 1.55; }
.ct-button-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
.ct-split-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 8px; }
.ct-split-source { min-width: 0; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.ct-seg { margin-top: 8px; padding: 9px 11px 10px; border: 1px solid var(--dsw-alias-border-l2, #e5e7eb); border-left: 3px solid transparent; border-radius: 9px; background: var(--dsw-alias-bg-layer-2, #f5f6f8); }
.ct-seg-selected { border-left-color: var(--dsw-alias-brand-primary, #4f6ef7); background: var(--dsw-alias-interactive-bg-hover, #eef2ff); }
.ct-seg-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 11.5px; }
.ct-seg-prompt { margin-top: 5px; font-size: 13px; line-height: 1.55; overflow-wrap: anywhere; white-space: pre-wrap; }
.ct-seg-reply { margin-top: 6px; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; white-space: pre-wrap; }
.ct-split-point { margin-bottom: 5px; padding: 2px 8px; border: 1px dashed var(--dsw-alias-border-l3, #d1d5db); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary, #6b7280); font: inherit; font-size: 11.5px; cursor: pointer; }
.ct-split-point:hover { color: var(--dsw-alias-brand-primary, #4f6ef7); border-color: var(--dsw-alias-brand-primary, #4f6ef7); }
.ct-split-point-on { color: var(--dsw-alias-brand-primary, #4f6ef7); border-style: solid; border-color: var(--dsw-alias-brand-primary, #4f6ef7); }
.ct-candidate { margin-top: 4px; color: var(--dsw-alias-state-business-primary, #4f6ef7); font-size: 11.5px; }
.ct-note { margin: 10px 0; padding: 9px 11px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2, #f5f6f8); color: var(--dsw-alias-label-secondary, #6b7280); font-size: 12px; line-height: 1.6; }
.ct-note-warn { border: 1px solid var(--dsw-alias-state-warn-primary, #b45309); color: var(--dsw-alias-state-warn-primary, #b45309); }
.ct-error { margin: 8px 0; color: var(--dsw-alias-state-error-primary, #dc2626); font-size: 12.5px; }
.ct-success { margin: 10px 0; padding: 11px 12px; border: 1px solid var(--dsw-alias-state-success-primary, #16a34a); border-radius: 10px; background: var(--dsw-alias-state-success-tertiary, transparent); }
.ct-success-title { font-weight: 600; margin-bottom: 6px; }
.ct-success-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 0; }
.ct-success-name { min-width: 0; overflow-wrap: anywhere; }
.ct-code { padding: 1px 5px; border-radius: 5px; background: var(--dsw-alias-bg-layer-2, #f5f6f8); color: var(--dsw-alias-label-secondary, #6b7280); font-family: var(--ds-font-family-code, ui-monospace, Menlo, Consolas, monospace); font-size: 11px; }
.ct-empty { padding: 36px 20px; text-align: center; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 13px; }
.ct-empty-title { margin-bottom: 8px; color: var(--dsw-alias-label-primary, #1f2328); font-size: 14px; font-weight: 600; }
.ct-loading { padding: 30px 20px; text-align: center; color: var(--dsw-alias-label-secondary, #6b7280); font-size: 13px; }
.ct-inline { display: inline-flex; align-items: center; gap: 6px; }
@media (max-width: 720px) {
  .ct-root { padding-top: calc(16px + var(--dsh-frame-top-clearance, 0px)); }
  .ct-shell { padding: 0 14px; }
  .ct-head { flex-direction: column; align-items: stretch; }
  .ct-head-actions { justify-content: flex-start; }
  .ct-title { font-size: 20px; }
  .ct-card-head { flex-wrap: wrap; }
  .ct-card-side { margin-left: auto; }
}
`

    const HEADER_CSS = `
.ct-header-action { appearance: none; display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 4px; box-sizing: border-box; height: 26px; min-height: 26px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, .28)); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary, #6b7280); font: inherit; font-size: 12px; line-height: 1; white-space: nowrap; cursor: pointer; transition: background-color .12s ease, border-color .12s ease, color .12s ease; }
.ct-header-action:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, .1)); color: var(--dsw-alias-label-primary, #1f2328); }
.ct-header-action:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #4f6ef7); outline-offset: 1px; }
.ct-header-action:disabled { cursor: default; opacity: .65; }
.ct-header-action-done { color: var(--dsw-alias-state-success-primary, #16a34a); border-color: var(--dsw-alias-state-success-primary, #16a34a); }
.ct-header-action-error { color: var(--dsw-alias-state-error-primary, #dc2626); border-color: var(--dsw-alias-state-error-primary, #dc2626); }
.ct-header-icon { display: block; flex: none; }
.ct-header-spinner { display: block; flex: none; box-sizing: border-box; width: 11px; height: 11px; border: 1.5px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: ct-header-spin .8s linear infinite; }
.ct-header-live { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@keyframes ct-header-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .ct-header-spinner { animation: none; border-right-color: currentColor; opacity: .6; }
  .ct-header-action { transition: none; }
}
`

    const ZH = {
      nav: '对话整理',
      commandLabel: '对话整理',
      commandDescription: '打开对话标题与话题整理页面',
      headerAction: '总结标题',
      headerActionBusy: '总结中…',
      headerActionDone: '已更新',
      headerActionRetry: '重试',
      headerActionTitle: '为当前对话总结简短标题（最多 10 个汉字或 6 个英文单词），并尽量与其他标题长度相近。',
      headerActionGenerating: '正在为当前对话总结标题…',
      headerActionSuccess: '标题已更新为「{title}」',
      headerActionError: '总结标题失败：{message}。点击可重试。',
      pageTitle: '对话整理',
      pageSubtitle: '整理会话标题；把混在一起的两个话题拆成两个独立对话。输入 /tidy 也可打开此页，或在对话标题栏点「总结标题」。',
      refresh: '刷新',
      optimizeTitles: '优化标题（{count}）',
      stop: '停止',
      working: '处理中…',
      retry: '重试',
      loading: '正在读取对话…',
      loadError: '无法读取对话列表。',
      requestFailed: '请求失败。',
      searchPlaceholder: '按标题、工作区或 id 搜索',
      onlyFlagged: '只看待整理',
      showArchived: '显示已归档',
      countText: '显示 {visible} / 共 {total} 个',
      listCapped: '共 {total} 个对话，仅加载了前 200 个；搜索和筛选只覆盖这部分。',
      empty: '还没有可整理的对话。',
      emptyFiltered: '没有符合当前筛选的对话。',
      clearFilters: '清除筛选',
      untitled: '（未命名）',
      ungrouped: '未分组',
      sourceUser: '手动标题',
      sourceAuto: '自动标题',
      sourceFallback: '回退标题',
      sourceNone: '无标题',
      sourceUnknown: '标题来源未知',
      flagGeneric: '标题太泛',
      flagRawPrompt: '像原始提问',
      flagTooLong: '标题过长',
      flagTooShort: '标题过短',
      flagFallback: '自动截取',
      flagOldAuto: '旧标题源',
      flagMissing: '无标题',
      badgeArchived: '已归档',
      badgeRunning: '运行中',
      badgeFork: '分叉',
      rename: '改名',
      save: '保存',
      cancel: '取消',
      generateTitle: '生成标题',
      split: '拆分',
      open: '打开',
      editTitle: '编辑对话标题',
      titleUpdated: '标题已更新为「{title}」，并固定为手动标题。',
      renamed: '标题已改为「{title}」。',
      titleEmpty: '标题不能为空。',
      splitTruncatedNote: '后半部分的承接稿较长，部分内容已省略；可恢复原对话查看完整记录。',
      batchProgress: '正在重新生成标题 {done}/{total}…',
      batchDone: '已重新生成并固定 {ok} 个标题；失败 {failed} 个。',
      batchStopped: '已停止，剩余对话未处理。',
      batchNone: '没有需要优化的自动标题。',
      batchFailuresTitle: '失败 {count} 个，可重试：',
      retryFailed: '重试失败项',
      dismiss: '关闭',
      noticeClose: '关闭提示',
      back: '返回列表',
      splitTitle: '拆分对话',
      splitSourceLabel: '原对话',
      splitRunningBlocked: '这个对话正在运行。请等当前回合结束后再拆分。',
      splitArchivedNote: '原对话当前已归档；拆分后仍保持归档。',
      splitSelectBoundary: '点击某个提问上方的按钮，从该提问开始拆出后半部分。',
      splitSelectedBoundary: '将从第 {n} 个用户提问（seq {seq}）开始拆出后半部分：',
      splitPromptListTitle: '选择拆分位置',
      splitHere: '从这里拆出后半部分',
      splitBoundarySelected: '已选择：从第 {n} 个提问开始拆分。',
      candidateTopicShort: '可能的话题切换',
      candidateExplicitShort: '明确的新话题',
      promptHead: '用户提问 {n}',
      replyHead: '助手回复',
      toolCallsMeta: '工具调用 {count} 次',
      noReplyText: '（这一轮没有文字回复）',
      splitTitles: '给两个对话起标题',
      splitTitleA: '前半部分标题',
      splitTitleB: '后半部分标题',
      splitArchiveLabel: '拆分后归档原对话（可恢复）',
      splitArchiveHint: '归档只是隐藏，可在归档管理中恢复。',
      splitConfirm: '确认拆分',
      splitWorking: '正在拆分…',
      splitNotes: '拆分方式：后半部分会创建一个独立对话，第一条消息是从原对话整理出的承接稿；原对话保留为前半部分。工具调用的详细结果不会逐条复制到后半部分，可恢复原对话查看完整记录。',
      splitNeedTwo: '至少需要两次用户提问才能拆分。',
      splitNoBoundary: '请先选择一个拆分位置。',
      splitRetryBlocked: '拆分请求未完成。为避免重复创建对话，已禁用重复提交；请返回列表检查是否已生成新对话，确认后再试。',
      splitResultTitle: '已拆成两个对话',
      splitResultSubtitle: '拆分完成；两个标题已固定为手动标题。',
      splitOpenA: '打开前半对话',
      splitOpenB: '打开后半对话',
      splitBackToList: '返回列表',
      splitOriginal: '原对话',
      splitWarnings: '提醒',
      splitArchived: '已归档',
      splitKept: '保留',
      splitTitlesNote: '标题可以先改好，再确认拆分；拆分后的标题会固定为手动标题。',
      splitTitlesEmptyHint: '标题留空时，会根据用户提问自动生成。',
      archive: '归档',
      unarchive: '取消归档',
      delete: '删除',
      archiveHint: '归档对话（从列表隐藏，可恢复）',
      unarchiveHint: '取消归档，恢复到普通列表',
      deleteHint: '删除对话记录（可选是否连带删除工作目录文件）',
      archiveActionLabel: '归档对话：{title}',
      unarchiveActionLabel: '取消归档对话：{title}',
      deleteActionLabel: '删除对话：{title}',
      archivedNotice: '已归档「{title}」。勾选“显示已归档”可以恢复。',
      unarchivedNotice: '已取消归档「{title}」。',
      deletedNotice: '已删除「{title}」。会话文件已移到本地回收站（conversation-tidy-trash），恢复方法见 README。',
      deletedFilesNotice: '已删除「{title}」。会话记录与工作目录中的文件、文件夹已移到本地回收站（conversation-tidy-trash），恢复方法见 README。',
      confirmArchiveTitle: '归档有活动中的对话？',
      confirmArchiveBody: '「{title}」还有进行中的活动。归档会先停止它当前的活动，再把它隐藏。',
      confirmArchiveAction: '停止并归档',
      confirmDeleteTitle: '删除这个对话？',
      confirmDeleteBody: '「{title}」的会话记录会被移到 DSH 目录下的本地回收站 conversation-tidy-trash，之后不再出现在对话列表里。共享附件不会被删除；需要时可按 README 的说明手动恢复。',
      confirmDeleteAction: '移到回收站',
      confirmDeleteFilesBody: '「{title}」的会话记录，以及该对话工作目录中的全部文件与文件夹，都会被移到 DSH 目录下的本地回收站 conversation-tidy-trash。此操作不会永久删除文件；恢复需要手动把文件夹移回原处。',
      confirmDeleteFilesAction: '连带删除文件',
      confirmSharedDeleteTitle: '工作目录被共用，仍要连带删除？',
      confirmSharedDeleteAction: '仍然连带删除',
      deleteFilesOption: '同时删除该对话工作目录中的全部文件与文件夹',
      deleteFilesOptionHint: '只移动该工作目录本身；共享附件不会删除。若目录被其他对话或工作区共用，会再确认一次。',
      deleteFilesPath: '工作目录：{path}',
      deleteFilesNoDir: '这个对话没有记录工作目录，只能删除会话记录。',
      confirmCancel: '取消',
      deleteRunningBlocked: '这个对话正在运行。请等当前回合结束后再删除。',
      deleteLiveBlocked: '这个对话还打开着。请先切换到其他对话，等它释放后再删除。',
      providerWarning: '自动标题提供者未接管（可能已有另一个标题提供者）。手动生成标题和改名仍然可用。',
    }

    const EN = {
      nav: 'Conversation tidy',
      commandLabel: 'Conversation tidy',
      commandDescription: 'Open the conversation title and topic organizer',
      headerAction: 'Tidy title',
      headerActionBusy: 'Tidying…',
      headerActionDone: 'Updated',
      headerActionRetry: 'Retry',
      headerActionTitle: 'Summarize this conversation into a short title (up to 10 CJK characters or 6 English words) that fits the length of the other titles.',
      headerActionGenerating: 'Generating a short title for this conversation…',
      headerActionSuccess: 'Title updated to "{title}"',
      headerActionError: 'Could not tidy the title: {message}. Click to retry.',
      pageTitle: 'Conversation tidy',
      pageSubtitle: 'Clean up session titles and split one conversation with two unrelated topics into two conversations. Type /tidy to open this page, or use “Tidy title” in the conversation header.',
      refresh: 'Refresh',
      optimizeTitles: 'Tidy titles ({count})',
      stop: 'Stop',
      working: 'Working…',
      retry: 'Retry',
      loading: 'Loading conversations…',
      loadError: 'Could not read the conversation list.',
      requestFailed: 'Request failed.',
      searchPlaceholder: 'Search title, workspace or id',
      onlyFlagged: 'Needs attention',
      showArchived: 'Show archived',
      countText: 'Showing {visible} of {total}',
      listCapped: 'There are {total} conversations; only the first 200 are loaded, and search/filter covers only them.',
      empty: 'No conversations to organize yet.',
      emptyFiltered: 'No conversations match the current filter.',
      clearFilters: 'Clear filters',
      untitled: '(Untitled)',
      ungrouped: 'Ungrouped',
      sourceUser: 'Manual title',
      sourceAuto: 'Auto title',
      sourceFallback: 'Fallback title',
      sourceNone: 'No title',
      sourceUnknown: 'Unknown title source',
      flagGeneric: 'Too generic',
      flagRawPrompt: 'Raw prompt',
      flagTooLong: 'Too long',
      flagTooShort: 'Too short',
      flagFallback: 'Auto excerpt',
      flagOldAuto: 'Old title source',
      flagMissing: 'Missing',
      badgeArchived: 'Archived',
      badgeRunning: 'Running',
      badgeFork: 'Forked',
      rename: 'Rename',
      save: 'Save',
      cancel: 'Cancel',
      generateTitle: 'Generate title',
      split: 'Split',
      open: 'Open',
      editTitle: 'Edit conversation title',
      titleUpdated: 'Title updated to "{title}" and pinned as a manual title.',
      renamed: 'Title changed to "{title}".',
      titleEmpty: 'Title must not be empty.',
      splitTruncatedNote: 'The handoff transcript for the later conversation was long, so some content was omitted; restore the source conversation for the full record.',
      batchProgress: 'Regenerating titles {done}/{total}…',
      batchDone: 'Regenerated and pinned {ok} titles; {failed} failed.',
      batchStopped: 'Stopped before all conversations were processed.',
      batchNone: 'There are no automatic titles to tidy.',
      batchFailuresTitle: '{count} failed; you can retry:',
      retryFailed: 'Retry failed',
      dismiss: 'Dismiss',
      noticeClose: 'Dismiss',
      back: 'Back to list',
      splitTitle: 'Split conversation',
      splitSourceLabel: 'Source conversation',
      splitRunningBlocked: 'This conversation is running. Wait for the current turn to finish before splitting.',
      splitArchivedNote: 'The source conversation is already archived; it stays archived after the split.',
      splitSelectBoundary: 'Pick a prompt above to start the second conversation there.',
      splitSelectedBoundary: 'The second conversation will start at user prompt {n} (seq {seq}):',
      splitPromptListTitle: 'Choose the split point',
      splitHere: 'Split from this prompt',
      splitBoundarySelected: 'Selected: the second conversation starts at prompt {n}.',
      candidateTopicShort: 'Possible topic change',
      candidateExplicitShort: 'Explicit new topic',
      promptHead: 'User prompt {n}',
      replyHead: 'Assistant reply',
      toolCallsMeta: '{count} tool calls',
      noReplyText: '(No text reply in this turn)',
      splitTitles: 'Titles for the two conversations',
      splitTitleA: 'Earlier conversation title',
      splitTitleB: 'Later conversation title',
      splitArchiveLabel: 'Archive the source conversation after splitting (reversible)',
      splitArchiveHint: 'Archiving only hides it; restore it from the archive manager.',
      splitConfirm: 'Split now',
      splitWorking: 'Splitting…',
      splitNotes: 'How it splits: the later part becomes a new conversation whose first message is a clean handoff transcript compiled from the source. The source is kept as the earlier conversation. Detailed tool results are not copied one by one into the later conversation; restore the archived source to read the full record.',
      splitNeedTwo: 'At least two user prompts are needed to split.',
      splitNoBoundary: 'Choose a split position first.',
      splitRetryBlocked: 'The split request did not finish. Repeated submission is disabled to avoid duplicate conversations; go back to the list, check for newly created conversations, and try again if needed.',
      splitResultTitle: 'Two conversations created',
      splitResultSubtitle: 'The split is done; both titles are pinned as manual titles.',
      splitOpenA: 'Open earlier conversation',
      splitOpenB: 'Open later conversation',
      splitBackToList: 'Back to list',
      splitOriginal: 'Source conversation',
      splitWarnings: 'Notes',
      splitArchived: 'Archived',
      splitKept: 'Kept',
      splitTitlesNote: 'You can edit the titles before confirming; split titles are pinned as manual titles.',
      splitTitlesEmptyHint: 'If a title is left empty, it is generated from the user prompts.',
      archive: 'Archive',
      unarchive: 'Unarchive',
      delete: 'Delete',
      archiveHint: 'Archive conversation (hide it from the list; reversible)',
      unarchiveHint: 'Unarchive conversation and restore it to the normal list',
      deleteHint: 'Delete conversation records (optionally delete its working directory too)',
      archiveActionLabel: 'Archive conversation: {title}',
      unarchiveActionLabel: 'Unarchive conversation: {title}',
      deleteActionLabel: 'Delete conversation: {title}',
      archivedNotice: 'Archived "{title}". Turn on "Show archived" to restore it.',
      unarchivedNotice: 'Unarchived "{title}".',
      deletedNotice: 'Deleted "{title}". Its session files were moved to the local recycle bin (conversation-tidy-trash); see the README for details.',
      deletedFilesNotice: 'Deleted "{title}". Its session records, and the files and folders in its working directory, were moved to the local recycle bin (conversation-tidy-trash); see the README for details.',
      confirmArchiveTitle: 'Archive a conversation with active work?',
      confirmArchiveBody: '"{title}" still has active work. Archiving will stop that activity first, then hide the conversation.',
      confirmArchiveAction: 'Stop and archive',
      confirmDeleteTitle: 'Delete this conversation?',
      confirmDeleteBody: 'The session files for "{title}" will be moved to conversation-tidy-trash under the DSH directory and will no longer appear in the conversation list. Shared attachments are not deleted; see the README for manual recovery.',
      confirmDeleteAction: 'Move to recycle bin',
      confirmDeleteFilesBody: 'The session records for "{title}", plus all files and folders in its working directory, will be moved to conversation-tidy-trash under the DSH directory. This does not permanently erase them; restoring requires moving the folders back manually.',
      confirmDeleteFilesAction: 'Delete files too',
      confirmSharedDeleteTitle: 'The working directory is shared. Delete it anyway?',
      confirmSharedDeleteAction: 'Delete files anyway',
      deleteFilesOption: 'Also delete all files and folders in this conversation\'s working directory',
      deleteFilesOptionHint: 'Only the working directory itself is moved; shared attachments are not deleted. If other conversations or workspaces share the directory, you will be asked once more.',
      deleteFilesPath: 'Working directory: {path}',
      deleteFilesNoDir: 'This conversation has no recorded working directory, so only its session records can be deleted.',
      confirmCancel: 'Cancel',
      deleteRunningBlocked: 'This conversation is running. Wait for the current turn to finish before deleting it.',
      deleteLiveBlocked: 'This conversation is still open. Switch to another conversation so it is released, then delete it.',
      providerWarning: 'The automatic title provider was not installed (another title provider may already be active). Manual title generation and renaming still work.',
    }


    async function callApi(op, payload, signal) {
      let response
      try {
        response = await fetch(ROUTE, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(Object.assign({ op }, payload || {})),
          signal,
        })
      } catch (error) {
        if (error && error.name === 'AbortError') throw error
        throw new Error((error && error.message) || 'network error')
      }
      let body
      try {
        body = await response.json()
      } catch {
        throw new Error('HTTP ' + response.status)
      }
      if (!body || body.ok !== true) {
        const error = new Error((body && body.error && body.error.message) || ('HTTP ' + response.status))
        if (body && body.error && typeof body.error.code === 'string') error.code = body.error.code
        throw error
      }
      return body.value
    }

    function createComponents(t, navigate) {
      const tf = (key, vars) => {
        let text
        try { text = t(key) } catch { text = key }
        if (typeof text !== 'string' || text.length === 0) text = key
        if (vars !== undefined) {
          for (const name of Object.keys(vars)) {
            text = text.split('{' + name + '}').join(String(vars[name]))
          }
        }
        return text
      }

      const FLAG_KEYS = {
        generic: 'flagGeneric',
        'raw-prompt': 'flagRawPrompt',
        'too-long': 'flagTooLong',
        'too-short': 'flagTooShort',
        fallback: 'flagFallback',
        'old-auto': 'flagOldAuto',
        missing: 'flagMissing',
      }
      const FLAG_CLASSES = {
        generic: 'ct-chip-warn',
        'raw-prompt': 'ct-chip-warn',
        'too-long': 'ct-chip-warn',
        'too-short': 'ct-chip-warn',
        'old-auto': 'ct-chip-info',
        fallback: 'ct-chip-muted',
        missing: 'ct-chip-bad',
      }
      const flagLabel = flag => tf(FLAG_KEYS[flag] || flag)
      const flagClass = flag => FLAG_CLASSES[flag] || ''
      const sourceLabel = (item) => {
        if (item.titleSource === 'user') return tf('sourceUser')
        if (item.titleSource === 'provider') return tf('sourceAuto')
        if (item.titleSource === 'fallback') return tf('sourceFallback')
        if (item.titleSource === 'none') return tf('sourceNone')
        return tf('sourceUnknown')
      }
      const workspaceOf = (item) => {
        if (item.workspace) return item.workspace
        if (item.cwd) {
          const parts = String(item.cwd).split(/[\\/]/).filter(Boolean)
          if (parts.length > 0) return parts[parts.length - 1]
          return item.cwd
        }
        return tf('ungrouped')
      }
      const formatTime = (value) => {
        if (typeof value !== 'number' || value <= 0) return ''
        try { return new Date(value).toLocaleString() } catch { return '' }
      }
      const shortId = id => String(id || '').slice(0, 8)

      function SidebarIcon(props) {
        const size = (props && props.size) || 16
        return h('svg', {
          width: size,
          height: size,
          viewBox: '0 0 36 36',
          fill: 'none',
          'aria-hidden': true,
          style: { display: 'block' },
        },
          h('rect', { x: 4, y: 6, width: 14, height: 15, rx: 4.5, stroke: 'currentColor', strokeWidth: 2 }),
          h('rect', { x: 18, y: 15, width: 14, height: 15, rx: 4.5, stroke: 'currentColor', strokeWidth: 2, opacity: 0.82 }),
          h('path', { d: 'M8 11h6M8 15h6M22 20h6M22 24h6', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', opacity: 0.72 }),
        )
      }

      const headerIcon = (tone) => {
        if (tone === 'busy') return h('span', { className: 'ct-header-spinner', 'aria-hidden': true })
        if (tone === 'done') {
          return h('svg', {
            className: 'ct-header-icon', width: 13, height: 13, viewBox: '0 0 24 24',
            fill: 'none', 'aria-hidden': true,
          }, h('path', {
            d: 'M5 12.5l4.2 4.2L19 6.8', stroke: 'currentColor', strokeWidth: 2.2,
            strokeLinecap: 'round', strokeLinejoin: 'round',
          }))
        }
        if (tone === 'error') {
          return h('svg', {
            className: 'ct-header-icon', width: 13, height: 13, viewBox: '0 0 24 24',
            fill: 'none', 'aria-hidden': true,
          },
            h('path', { d: 'M4 11a8 8 0 1 1 2.3 6.4', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' }),
            h('path', { d: 'M4 5v6h6', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' })
          )
        }
        return h('svg', {
          className: 'ct-header-icon', width: 13, height: 13, viewBox: '0 0 24 24',
          fill: 'none', 'aria-hidden': true,
        },
          h('path', {
            d: 'M11 3.5l1.8 4.7 4.7 1.8-4.7 1.8L11 16.5l-1.8-4.7L4.5 10l4.7-1.8L11 3.5Z',
            stroke: 'currentColor', strokeWidth: 1.7, strokeLinejoin: 'round',
          }),
          h('path', { d: 'M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z', fill: 'currentColor' })
        )
      }

      /** Compact action in the conversation header: one click renames this session. */
      function HeaderButton(props) {
        const sessionId = props && props.sessionId
        const [busy, setBusy] = React.useState(false)
        const [outcome, setOutcome] = React.useState(null)
        const requestRef = React.useRef(null)
        const timerRef = React.useRef(null)
        const mountedRef = React.useRef(true)

        const clearTimer = () => {
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
        }

        React.useEffect(() => {
          mountedRef.current = true
          return () => {
            mountedRef.current = false
            requestRef.current = null
            clearTimer()
          }
        }, [])

        // A new session gets a fresh state; responses for the previous session
        // are ignored because their request token no longer matches.
        React.useEffect(() => {
          requestRef.current = null
          clearTimer()
          setBusy(false)
          setOutcome(null)
        }, [sessionId])

        const generate = async () => {
          if (requestRef.current !== null) return
          if (typeof sessionId !== 'string' || sessionId.length === 0) return
          const token = {}
          requestRef.current = token
          clearTimer()
          setBusy(true)
          setOutcome(null)
          try {
            const result = await callApi('refreshTitle', { sessionId })
            if (!mountedRef.current || requestRef.current !== token) return
            const title = result && typeof result.title === 'string' ? result.title : ''
            requestRef.current = null
            setBusy(false)
            setOutcome({ tone: 'done', message: tf('headerActionSuccess', { title }) })
            timerRef.current = setTimeout(() => {
              timerRef.current = null
              if (mountedRef.current && requestRef.current === null) setOutcome(null)
            }, 3200)
          } catch (error) {
            if (!mountedRef.current || requestRef.current !== token) return
            requestRef.current = null
            setBusy(false)
            setOutcome({
              tone: 'error',
              message: tf('headerActionError', { message: (error && error.message) || tf('requestFailed') }),
            })
          }
        }

        const tone = busy ? 'busy' : outcome ? outcome.tone : 'idle'
        const label = tone === 'busy' ? tf('headerActionBusy')
          : tone === 'done' ? tf('headerActionDone')
            : tone === 'error' ? tf('headerActionRetry')
              : tf('headerAction')
        const tooltip = tone === 'busy' ? tf('headerActionGenerating')
          : outcome ? outcome.message
            : tf('headerActionTitle')
        const disabled = busy || typeof sessionId !== 'string' || sessionId.length === 0

        return h(React.Fragment, null,
          h('style', null, HEADER_CSS),
          h('button', {
            type: 'button',
            className: 'ct-header-action'
              + (tone === 'done' ? ' ct-header-action-done' : '')
              + (tone === 'error' ? ' ct-header-action-error' : ''),
            onClick: generate,
            disabled,
            title: tooltip,
            'aria-busy': busy ? 'true' : undefined,
          },
            headerIcon(tone),
            h('span', { className: 'ct-header-label' }, label)
          ),
          h('span', {
            className: 'ct-header-live',
            role: tone === 'error' ? 'alert' : 'status',
            'aria-live': tone === 'error' ? 'assertive' : 'polite',
          }, busy ? '' : (outcome ? outcome.message : ''))
        )
      }

      function renderNotice(p) {
        const notice = p.notice
        if (!notice) return null
        const toneClass = notice.tone === 'error' ? ' ct-notice-error'
          : notice.tone === 'success' ? ' ct-notice-success'
            : notice.tone === 'warn' ? ' ct-notice-warn' : ''
        return h('div', { className: 'ct-notice' + toneClass, role: notice.tone === 'error' ? 'alert' : 'status' },
          h('div', null, notice.text),
          h('button', { type: 'button', className: 'ct-notice-close', onClick: () => p.setNotice(null), 'aria-label': tf('noticeClose') }, '×')
        )
      }

      function renderConfirm(p) {
        const confirm = p.confirm
        if (!confirm) return null
        const item = confirm.item
        const title = (item && item.title) || tf('untitled')
        const isArchive = confirm.kind === 'archive'
        const wantsFiles = !isArchive && confirm.deleteWorkspaceFiles === true
        const sharedWarning = wantsFiles && confirm.sharedWarning === true
        const workingDirectory = !isArchive && typeof item?.cwd === 'string' && item.cwd.trim().length > 0 ? item.cwd : ''
        const message = confirm.message || (isArchive
          ? tf('confirmArchiveBody', { title })
          : wantsFiles
            ? tf('confirmDeleteFilesBody', { title })
            : tf('confirmDeleteBody', { title }))
        const heading = tf(isArchive
          ? 'confirmArchiveTitle'
          : sharedWarning ? 'confirmSharedDeleteTitle' : 'confirmDeleteTitle')
        const actionLabel = tf(isArchive
          ? 'confirmArchiveAction'
          : sharedWarning ? 'confirmSharedDeleteAction'
            : wantsFiles ? 'confirmDeleteFilesAction' : 'confirmDeleteAction')
        return h('div', {
          className: 'ct-confirm' + (isArchive ? ' ct-confirm-archive' : sharedWarning ? ' ct-confirm-warn' : ''),
          role: 'group',
          'aria-label': heading,
        },
          h('div', { className: 'ct-confirm-title' }, heading),
          h('div', { className: 'ct-confirm-text' }, message),
          isArchive
            ? null
            : h('label', { className: 'ct-confirm-option' + (workingDirectory === '' ? ' ct-confirm-option-disabled' : '') },
                h('input', {
                  type: 'checkbox',
                  checked: workingDirectory !== '' && wantsFiles,
                  disabled: workingDirectory === '',
                  onChange: event => p.setConfirm({
                    ...confirm,
                    deleteWorkspaceFiles: event.target.checked === true,
                    sharedWarning: false,
                    message: '',
                  }),
                }),
                h('span', null, tf('deleteFilesOption'))
              ),
          isArchive
            ? null
            : h('div', { className: 'ct-confirm-path' }, workingDirectory !== '' ? tf('deleteFilesPath', { path: workingDirectory }) : tf('deleteFilesNoDir')),
          isArchive
            ? null
            : h('div', { className: 'ct-confirm-hint' }, tf('deleteFilesOptionHint')),
          h('div', { className: 'ct-confirm-actions' },
            h('button', {
              type: 'button',
              className: 'ct-btn' + (isArchive ? ' ct-btn-primary' : ' ct-btn-danger'),
              onClick: isArchive ? p.acceptArchive : p.acceptDelete,
            }, actionLabel),
            h('button', { type: 'button', className: 'ct-btn', onClick: () => p.setConfirm(null) }, tf('confirmCancel'))
          )
        )
      }

      function renderBatch(p) {
        const batch = p.batch
        if (!batch) return null
        const percent = batch.total > 0 ? Math.round((batch.done / batch.total) * 100) : 0
        return h('div', { className: 'ct-batch' },
          h('div', { className: 'ct-batch-row' },
            h('div', { className: 'ct-batch-text' }, tf('batchProgress', { done: batch.done, total: batch.total })),
            batch.running ? h('button', { type: 'button', className: 'ct-btn', onClick: p.stopBatch }, tf('stop')) : null
          ),
          h('div', { className: 'ct-progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': batch.total, 'aria-valuenow': batch.done },
            h('div', { className: 'ct-progress-bar', style: { width: percent + '%' } })
          )
        )
      }

      function renderBatchFailures(p) {
        const failures = p.batchFailures || []
        if (failures.length === 0) return null
        return h('div', { className: 'ct-batch ct-batch-failures' },
          h('div', { className: 'ct-batch-row' },
            h('div', { className: 'ct-batch-text' }, tf('batchFailuresTitle', { count: failures.length })),
            h('div', { className: 'ct-button-row', style: { marginTop: 0 } },
              h('button', {
                type: 'button',
                className: 'ct-btn',
                disabled: p.busyId !== '' || (p.batch !== null && p.batch.running),
                onClick: p.retryFailures,
              }, tf('retryFailed')),
              h('button', { type: 'button', className: 'ct-btn', onClick: () => p.setBatchFailures([]) }, tf('dismiss'))
            )
          ),
          failures.map(failure => h('div', { key: failure.sessionId, className: 'ct-batch-failure' },
            h('span', { className: 'ct-batch-failure-title' }, failure.title || shortId(failure.sessionId)),
            h('span', { className: 'ct-muted' }, failure.message)
          ))
        )
      }

      function renderEmpty(p) {
        const hasFilter = p.query.trim().length > 0 || p.onlyFlagged
        if (hasFilter && p.items.length > 0) {
          return h('div', { className: 'ct-empty' },
            h('div', { className: 'ct-empty-title' }, tf('emptyFiltered')),
            h('button', { type: 'button', className: 'ct-btn', onClick: () => { p.setQuery(''); p.setOnlyFlagged(false) } }, tf('clearFilters'))
          )
        }
        return h('div', { className: 'ct-empty' }, h('div', { className: 'ct-empty-title' }, tf('empty')))
      }

      function renderSplitResult(p, result) {
        const warnings = result.warnings || []
        return h('div', { className: 'ct-success' },
          h('div', { className: 'ct-success-title' }, tf('splitResultTitle')),
          h('div', { className: 'ct-success-row' },
            h('div', { className: 'ct-success-name' },
              h('div', null, tf('splitTitleA') + ': ' + (result.a.title || tf('untitled'))),
              h('div', { className: 'ct-hint' }, h('span', { className: 'ct-code' }, result.a.sessionId))
            ),
            h('button', { type: 'button', className: 'ct-btn ct-btn-primary', onClick: () => p.handleOpen(result.a.sessionId) }, tf('splitOpenA'))
          ),
          h('div', { className: 'ct-success-row' },
            h('div', { className: 'ct-success-name' },
              h('div', null, tf('splitTitleB') + ': ' + (result.b.title || tf('untitled'))),
              h('div', { className: 'ct-hint' }, h('span', { className: 'ct-code' }, result.b.sessionId))
            ),
            h('button', { type: 'button', className: 'ct-btn ct-btn-primary', onClick: () => p.handleOpen(result.b.sessionId) }, tf('splitOpenB'))
          ),
          h('div', { className: 'ct-success-row' },
            h('div', { className: 'ct-success-name' },
              h('div', null, tf('splitOriginal') + ': ' + (result.source.title || tf('untitled'))),
              h('div', { className: 'ct-hint' }, h('span', { className: 'ct-code' }, result.source.sessionId))
            ),
            h('span', { className: 'ct-chip' }, result.source.archived ? tf('splitArchived') : tf('splitKept'))
          ),
          result.handoffTruncated ? h('div', { className: 'ct-note' }, tf('splitTruncatedNote')) : null,
          warnings.length > 0
            ? h('div', { className: 'ct-note' },
                h('div', { style: { fontWeight: 600 } }, tf('splitWarnings')),
                warnings.map((warning, index) => h('div', { key: index }, warning))
              )
            : null,
          h('div', { className: 'ct-button-row' },
            h('button', { type: 'button', className: 'ct-btn', onClick: p.backToList }, tf('splitBackToList'))
          )
        )
      }

      function renderCard(p, item) {
        const flags = item.flags || []
        const isEditing = p.editing !== null && p.editing.sessionId === item.sessionId
        const thisBusy = p.busyId === item.sessionId
        const batchRunning = p.batch !== null && p.batch.running === true
        const busy = p.busyId !== '' || batchRunning
        const running = item.running === true
        return h('div', { key: item.sessionId, className: 'ct-card' },
          h('div', { className: 'ct-card-head' },
            h('div', { className: 'ct-card-main' },
              isEditing
                ? h('form', { className: 'ct-form', onSubmit: (event) => { event.preventDefault(); p.saveEdit() } },
                    h('div', { className: 'ct-form-row' },
                      h('input', {
                        className: 'ct-input',
                        value: p.editing.title,
                        onChange: event => p.setEditing({ sessionId: item.sessionId, title: event.target.value }),
                        'aria-label': tf('editTitle'),
                        autoFocus: true,
                        onKeyDown: (event) => {
                          if (event.key === 'Escape') { event.preventDefault(); p.cancelEdit() }
                        },
                      }),
                      h('button', { type: 'submit', className: 'ct-btn ct-btn-primary', disabled: busy }, tf('save')),
                      h('button', { type: 'button', className: 'ct-btn', disabled: busy, onClick: p.cancelEdit }, tf('cancel'))
                    )
                  )
                : h('div', { className: 'ct-card-title' },
                    [
                      h('span', { key: 'title', className: 'ct-title-text' }, item.title || tf('untitled')),
                      ...flags.map(flag => h('span', { key: flag, className: 'ct-chip ' + flagClass(flag) }, flagLabel(flag))),
                    ]
                  )
            ),
            h('div', { className: 'ct-card-side' },
              h('button', {
                type: 'button',
                className: 'ct-btn ct-btn-quick',
                disabled: busy,
                title: item.archived ? tf('unarchiveHint') : tf('archiveHint'),
                'aria-label': tf(item.archived ? 'unarchiveActionLabel' : 'archiveActionLabel', { title: item.title || tf('untitled') }),
                onClick: () => (item.archived ? p.unarchiveOne(item) : p.archiveOne(item)),
              }, item.archived ? tf('unarchive') : tf('archive')),
              h('button', {
                type: 'button',
                className: 'ct-btn ct-btn-quick ct-btn-danger',
                disabled: busy,
                title: tf('deleteHint'),
                'aria-label': tf('deleteActionLabel', { title: item.title || tf('untitled') }),
                onClick: () => p.askDelete(item),
              }, tf('delete'))
            )
          ),
          h('div', { className: 'ct-meta' },
            h('span', null, workspaceOf(item)),
            formatTime(item.updatedAt) ? h('span', null, formatTime(item.updatedAt)) : null,
            h('span', { className: 'ct-muted', title: item.sessionId }, shortId(item.sessionId)),
            h('span', { className: 'ct-chip' }, sourceLabel(item)),
            item.archived ? h('span', { className: 'ct-chip' }, tf('badgeArchived')) : null,
            running ? h('span', { className: 'ct-chip ct-chip-warn' }, tf('badgeRunning')) : null,
            item.isFork ? h('span', { className: 'ct-chip ct-chip-muted' }, tf('badgeFork')) : null
          ),
          h('div', { className: 'ct-actions' },
            h('button', { type: 'button', className: 'ct-btn', disabled: busy, onClick: () => p.startEdit(item) }, tf('rename')),
            h('button', { type: 'button', className: 'ct-btn', disabled: busy || running, onClick: () => p.refreshOne(item) }, thisBusy ? tf('working') : tf('generateTitle')),
            h('button', { type: 'button', className: 'ct-btn', disabled: busy, onClick: () => p.openSplit(item) }, tf('split')),
            h('button', { type: 'button', className: 'ct-btn ct-btn-link', disabled: busy, onClick: () => p.handleOpen(item.sessionId) }, tf('open'))
          )
        )
      }

      function renderList(p) {
        const batchRunning = p.batch !== null && p.batch.running === true
        const count = p.batchTargets.length
        return h('div', { className: 'ct-list-view' },
          h('div', { className: 'ct-head' },
            h('div', { className: 'ct-head-copy' },
              h('h1', { className: 'ct-title' }, tf('pageTitle')),
              h('p', { className: 'ct-sub' }, tf('pageSubtitle'))
            ),
            h('div', { className: 'ct-head-actions' },
              h('button', { type: 'button', className: 'ct-btn', disabled: p.loading || batchRunning || p.busyId !== '', onClick: p.refreshList }, tf('refresh')),
              h('button', { type: 'button', className: 'ct-btn ct-btn-primary', disabled: p.loading || batchRunning || p.busyId !== '' || count === 0, onClick: p.runBatch }, tf('optimizeTitles', { count }))
            )
          ),
          renderNotice(p),
          renderConfirm(p),
          p.providerActive === false ? h('div', { className: 'ct-note ct-note-warn' }, tf('providerWarning')) : null,
          h('div', { className: 'ct-toolbar' },
            h('input', {
              className: 'ct-input ct-search',
              type: 'search',
              value: p.query,
              onChange: event => p.setQuery(event.target.value),
              placeholder: tf('searchPlaceholder'),
              'aria-label': tf('searchPlaceholder'),
            }),
            h('button', { type: 'button', className: 'ct-toggle' + (p.onlyFlagged ? ' ct-toggle-on' : ''), 'aria-pressed': p.onlyFlagged, onClick: () => p.setOnlyFlagged(value => !value) }, tf('onlyFlagged')),
            h('button', { type: 'button', className: 'ct-toggle' + (p.includeArchived ? ' ct-toggle-on' : ''), 'aria-pressed': p.includeArchived, onClick: () => p.setIncludeArchived(value => !value) }, tf('showArchived')),
            h('div', { className: 'ct-count' }, tf('countText', { visible: p.filtered.length, total: p.total }))
          ),
          renderBatch(p),
          renderBatchFailures(p),
          p.truncated ? h('div', { className: 'ct-note' }, tf('listCapped', { total: p.total })) : null,
          p.loadError
            ? h('div', { className: 'ct-note ct-note-warn' },
                h('div', null, p.loadError),
                h('div', { className: 'ct-button-row' },
                  h('button', { type: 'button', className: 'ct-btn', onClick: p.refreshList }, tf('retry'))
                )
              )
            : null,
          p.loading && p.filtered.length === 0 ? h('div', { className: 'ct-loading' }, tf('loading')) : null,
          !p.loading && !p.loadError && p.filtered.length === 0 ? renderEmpty(p) : null,
          h('div', { className: 'ct-list' }, p.filtered.map(item => renderCard(p, item)))
        )
      }

      function renderSplit(p) {
        const view = p.view
        const detail = view.detail
        const session = detail && detail.session
        const busy = view.submitting === true
        const selectedSegment = view.boundaryIndex === null || detail === null || detail.segments === undefined
          ? null
          : detail.segments[view.boundaryIndex] ?? null
        const header = h('div', { className: 'ct-head' },
          h('div', { className: 'ct-head-copy' },
            h('h1', { className: 'ct-title' }, tf('splitTitle')),
            h('p', { className: 'ct-sub' }, view.result ? tf('splitResultSubtitle') : tf('splitSelectBoundary'))
          ),
          h('div', { className: 'ct-head-actions' },
            h('button', { type: 'button', className: 'ct-btn', disabled: busy, onClick: p.backToList }, tf('back'))
          )
        )
        if (view.result) {
          return h('div', { className: 'ct-split-view' }, header, renderNotice(p), renderSplitResult(p, view.result))
        }
        const children = [header, renderNotice(p)]
        if (view.loading) children.push(h('div', { className: 'ct-loading' }, tf('loading')))
        if (view.loadError) children.push(h('div', { className: 'ct-error', role: 'alert' }, view.loadError))
        if (!view.loading && !detail && !view.loadError) children.push(h('div', { className: 'ct-note ct-note-warn' }, tf('loadError')))
        if (detail) {
          children.push(h('div', { className: 'ct-split-head' },
            h('div', { className: 'ct-split-source' }, tf('splitSourceLabel') + ': ' + ((session && session.title) || tf('untitled')))
          ))
          children.push(h('div', { className: 'ct-meta' },
            h('span', { className: 'ct-muted', title: session && session.sessionId }, shortId(session && session.sessionId)),
            session && session.archived ? h('span', { className: 'ct-chip' }, tf('badgeArchived')) : null,
            session && session.running ? h('span', { className: 'ct-chip ct-chip-warn' }, tf('badgeRunning')) : null
          ))
          if (session && session.running) children.push(h('div', { className: 'ct-note ct-note-warn' }, tf('splitRunningBlocked')))
          if (session && session.archived) children.push(h('div', { className: 'ct-note' }, tf('splitArchivedNote')))
          children.push(h('div', { className: 'ct-note' }, tf('splitNotes')))
          if (detail.segments.length < 2) {
            children.push(h('div', { className: 'ct-note ct-note-warn' }, tf('splitNeedTwo')))
          } else {
            children.push(h('div', { className: 'ct-sub', style: { marginTop: 6 } }, tf('splitPromptListTitle')))
            children.push(h('div', { className: 'ct-list' }, detail.segments.map((segment) => {
              const candidate = (detail.candidates || []).find(c => c.index === segment.index)
              const selected = view.boundaryIndex === segment.index
              return h('div', { key: segment.atSeq, className: 'ct-seg' + (selected ? ' ct-seg-selected' : '') },
                segment.index > 0
                  ? h('button', {
                      type: 'button',
                      className: 'ct-split-point' + (selected ? ' ct-split-point-on' : ''),
                      disabled: busy || view.locked,
                      onClick: () => p.selectBoundary(segment.index),
                    }, selected ? tf('splitBoundarySelected', { n: segment.promptIndex }) : tf('splitHere'))
                  : null,
                candidate
                  ? h('div', { className: 'ct-candidate' }, candidate.reason === 'explicit' ? tf('candidateExplicitShort') : tf('candidateTopicShort'))
                  : null,
                h('div', { className: 'ct-seg-head' },
                  h('span', null, tf('promptHead', { n: segment.promptIndex })),
                  h('span', { className: 'ct-code' }, 'seq ' + segment.atSeq)
                ),
                h('div', { className: 'ct-seg-prompt' }, segment.promptText),
                segment.replyText
                  ? h('div', { className: 'ct-seg-reply' },
                      h('div', { className: 'ct-label' }, tf('replyHead')),
                      segment.replyText
                    )
                  : h('div', { className: 'ct-seg-reply' }, segment.toolCallCount > 0 ? tf('toolCallsMeta', { count: segment.toolCallCount }) : tf('noReplyText'))
              )
            })))
            children.push(h('div', { className: 'ct-card', style: { marginTop: 14 } },
              h('div', { className: 'ct-split-source' }, tf('splitTitles')),
              h('div', { className: 'ct-hint' }, tf('splitTitlesNote')),
              selectedSegment
                ? h('div', { className: 'ct-note' },
                    h('div', { className: 'ct-label' }, tf('splitSelectedBoundary', { n: selectedSegment.promptIndex, seq: selectedSegment.atSeq })),
                    h('div', { className: 'ct-seg-prompt' }, selectedSegment.promptText.length > 220 ? selectedSegment.promptText.slice(0, 220) + '…' : selectedSegment.promptText)
                  )
                : null,
              h('label', { className: 'ct-field' },
                h('span', { className: 'ct-label' }, tf('splitTitleA')),
                h('input', {
                  className: 'ct-input',
                  value: view.titleA,
                  disabled: busy || view.locked,
                  'aria-label': tf('splitTitleA'),
                  onChange: event => p.setView(v => v.mode === 'split' ? { ...v, titleA: event.target.value } : v),
                })
              ),
              h('label', { className: 'ct-field' },
                h('span', { className: 'ct-label' }, tf('splitTitleB')),
                h('input', {
                  className: 'ct-input',
                  value: view.titleB,
                  disabled: busy || view.locked,
                  'aria-label': tf('splitTitleB'),
                  onChange: event => p.setView(v => v.mode === 'split' ? { ...v, titleB: event.target.value } : v),
                })
              ),
              h('div', { className: 'ct-hint' }, tf('splitTitlesEmptyHint')),
              session && !session.archived
                ? h('label', { className: 'ct-inline', style: { marginTop: 10, cursor: 'pointer' } },
                    h('input', {
                      type: 'checkbox',
                      checked: view.archiveSource,
                      disabled: busy || view.locked,
                      onChange: event => p.setView(v => v.mode === 'split' ? { ...v, archiveSource: event.target.checked } : v),
                    }),
                    h('span', null, tf('splitArchiveLabel'))
                  )
                : null,
              session && !session.archived ? h('div', { className: 'ct-hint' }, tf('splitArchiveHint')) : null,
              view.atSeq === null ? h('div', { className: 'ct-hint', style: { marginTop: 8 } }, tf('splitNoBoundary')) : null,
              view.error ? h('div', { className: 'ct-error', role: 'alert' }, view.error) : null,
              view.locked ? h('div', { className: 'ct-note ct-note-warn' }, tf('splitRetryBlocked')) : null,
              h('div', { className: 'ct-button-row' },
                h('button', {
                  type: 'button',
                  className: 'ct-btn ct-btn-primary',
                  disabled: busy || view.locked || view.atSeq === null || (session && session.running === true) || detail.segments.length < 2,
                  onClick: p.submitSplit,
                }, busy ? tf('splitWorking') : tf('splitConfirm')),
                h('button', { type: 'button', className: 'ct-btn', disabled: busy, onClick: p.backToList }, tf('cancel'))
              )
            ))
          }
        }
        return h('div', { className: 'ct-split-view' }, ...children)
      }

      function Panel() {
        const [items, setItems] = React.useState([])
        const [total, setTotal] = React.useState(0)
        const [truncated, setTruncated] = React.useState(false)
        const [loading, setLoading] = React.useState(true)
        const [loadError, setLoadError] = React.useState('')
        const [query, setQuery] = React.useState('')
        const [onlyFlagged, setOnlyFlagged] = React.useState(false)
        const [includeArchived, setIncludeArchived] = React.useState(false)
        const [providerActive, setProviderActive] = React.useState(true)
        const [reloadKey, setReloadKey] = React.useState(0)
        const [notice, setNotice] = React.useState(null)
        const [busyId, setBusyId] = React.useState('')
        const [editing, setEditing] = React.useState(null)
        const [confirm, setConfirm] = React.useState(null)
        const [batch, setBatch] = React.useState(null)
        const [batchFailures, setBatchFailures] = React.useState([])
        const [view, setView] = React.useState({ mode: 'list' })
        const batchCancelRef = React.useRef(false)
        const mountedRef = React.useRef(true)

        React.useEffect(() => () => { mountedRef.current = false }, [])

        React.useEffect(() => {
          const controller = new AbortController()
          setLoading(true)
          setLoadError('')
          callApi('list', { includeArchived }, controller.signal)
            .then((data) => {
              if (controller.signal.aborted || !mountedRef.current) return
              setItems(Array.isArray(data && data.items) ? data.items : [])
              setTotal(typeof (data && data.total) === 'number' ? data.total : 0)
              setTruncated(Boolean(data && data.truncated))
              setProviderActive(!(data && data.providerActive === false))
            })
            .catch((error) => {
              if (controller.signal.aborted || (error && error.name === 'AbortError') || !mountedRef.current) return
              setLoadError((error && error.message) || tf('loadError'))
            })
            .finally(() => {
              if (!controller.signal.aborted && mountedRef.current) setLoading(false)
            })
          return () => controller.abort()
        }, [includeArchived, reloadKey])

        React.useEffect(() => {
          if (notice === null) return undefined
          const timer = setTimeout(() => {
            if (mountedRef.current) setNotice(null)
          }, notice.tone === 'error' ? 12000 : 8000)
          return () => clearTimeout(timer)
        }, [notice])

        const filtered = React.useMemo(() => {
          const q = query.trim().toLowerCase()
          return items.filter((item) => {
            if (onlyFlagged && (!item.flags || item.flags.length === 0)) return false
            if (q.length === 0) return true
            const haystack = [
              item.title,
              item.workspace,
              item.cwd,
              item.sessionId,
              sourceLabel(item),
              ...(item.flags || []).map(flagLabel),
            ].filter(Boolean).join(' ').toLowerCase()
            return haystack.includes(q)
          })
        }, [items, query, onlyFlagged])

        const batchTargets = React.useMemo(
          () => filtered.filter(item => item.titleSource !== 'user' && item.flags && item.flags.length > 0 && !item.archived && !item.running),
          [filtered]
        )

        const refreshList = () => setReloadKey(value => value + 1)
        const fail = (error) => {
          if (!mountedRef.current) return
          setNotice({ tone: 'error', text: (error && error.message) || tf('requestFailed') })
        }
        const startEdit = (item) => { setEditing({ sessionId: item.sessionId, title: item.title || '' }); setNotice(null) }
        const cancelEdit = () => setEditing(null)

        const saveEdit = async () => {
          if (editing === null || busyId !== '' || (batch !== null && batch.running)) return
          const title = editing.title.trim()
          if (title.length === 0) { setNotice({ tone: 'error', text: tf('titleEmpty') }); return }
          const id = editing.sessionId
          setBusyId(id)
          setNotice(null)
          try {
            const result = await callApi('rename', { sessionId: id, title })
            if (!mountedRef.current) return
            setEditing(null)
            setItems(prev => prev.map(item => item.sessionId === id
              ? { ...item, title: result.title, titleSource: 'user', titleProvider: null, flags: [] }
              : item))
            setNotice({ tone: 'success', text: tf('renamed', { title: result.title }) })
          } catch (error) {
            fail(error)
          } finally {
            if (mountedRef.current) setBusyId('')
          }
        }

        const refreshOne = async (item) => {
          if (busyId !== '' || (batch !== null && batch.running)) return
          const id = item.sessionId
          setBusyId(id)
          setNotice(null)
          try {
            const result = await callApi('refreshTitle', { sessionId: id })
            if (!mountedRef.current) return
            setItems(prev => prev.map(current => current.sessionId === id
              ? { ...current, title: result.title, titleSource: 'user', titleProvider: null, flags: [] }
              : current))
            setNotice({ tone: 'success', text: tf('titleUpdated', { title: result.title }) })
          } catch (error) {
            fail(error)
          } finally {
            if (mountedRef.current) setBusyId('')
          }
        }

        const applyArchived = (item, archived) => {
          if (archived) {
            if (includeArchived) {
              setItems(prev => prev.map(current => current.sessionId === item.sessionId
                ? { ...current, archived: true, running: false }
                : current))
            } else {
              setItems(prev => prev.filter(current => current.sessionId !== item.sessionId))
              setTotal(prev => Math.max(0, prev - 1))
            }
            return
          }
          setItems(prev => prev.map(current => current.sessionId === item.sessionId
            ? { ...current, archived: false }
            : current))
        }

        const archiveOne = async (item) => {
          if (busyId !== '' || (batch !== null && batch.running)) return
          const id = item.sessionId
          setConfirm(null)
          setBusyId(id)
          setNotice(null)
          try {
            await callApi('archiveSession', { sessionId: id })
            if (!mountedRef.current) return
            applyArchived(item, true)
            if (editing !== null && editing.sessionId === id) setEditing(null)
            setNotice({ tone: 'success', text: tf('archivedNotice', { title: item.title || tf('untitled') }) })
          } catch (error) {
            if (!mountedRef.current) return
            if (error && error.code === 'conversation-tidy/active-session') {
              setConfirm({ kind: 'archive', item, message: (error && error.message) || '' })
            } else {
              fail(error)
            }
          } finally {
            if (mountedRef.current) setBusyId('')
          }
        }

        const acceptArchive = async () => {
          if (confirm === null || confirm.kind !== 'archive') return
          if (busyId !== '' || (batch !== null && batch.running)) return
          const item = confirm.item
          const id = item.sessionId
          setConfirm(null)
          setBusyId(id)
          setNotice(null)
          try {
            await callApi('archiveSession', { sessionId: id, stopActivity: true })
            if (!mountedRef.current) return
            applyArchived(item, true)
            if (editing !== null && editing.sessionId === id) setEditing(null)
            setNotice({ tone: 'success', text: tf('archivedNotice', { title: item.title || tf('untitled') }) })
          } catch (error) {
            fail(error)
          } finally {
            if (mountedRef.current) setBusyId('')
          }
        }

        const unarchiveOne = async (item) => {
          if (busyId !== '' || (batch !== null && batch.running)) return
          const id = item.sessionId
          setConfirm(null)
          setBusyId(id)
          setNotice(null)
          try {
            await callApi('unarchiveSession', { sessionId: id })
            if (!mountedRef.current) return
            applyArchived(item, false)
            setNotice({ tone: 'success', text: tf('unarchivedNotice', { title: item.title || tf('untitled') }) })
          } catch (error) {
            fail(error)
          } finally {
            if (mountedRef.current) setBusyId('')
          }
        }

        const askDelete = (item) => {
          if (busyId !== '' || (batch !== null && batch.running)) return
          if (item.running === true) {
            setConfirm(null)
            setNotice({ tone: 'error', text: tf('deleteRunningBlocked') })
            return
          }
          if (item.agentAvailable === true) {
            setConfirm(null)
            setNotice({ tone: 'error', text: tf('deleteLiveBlocked') })
            return
          }
          setEditing(null)
          setNotice(null)
          setConfirm({ kind: 'delete', item, deleteWorkspaceFiles: false, sharedWarning: false })
        }

        const acceptDelete = async () => {
          if (confirm === null || confirm.kind !== 'delete') return
          if (busyId !== '' || (batch !== null && batch.running)) return
          const item = confirm.item
          const id = item.sessionId
          const deleteWorkspaceFiles = confirm.deleteWorkspaceFiles === true
          const confirmSharedWorkspace = confirm.sharedWarning === true
          setConfirm(null)
          setBusyId(id)
          setNotice(null)
          try {
            const payload = { sessionId: id, deleteWorkspaceFiles }
            if (confirmSharedWorkspace) payload.confirmSharedWorkspace = true
            const result = await callApi('deleteSession', payload)
            if (!mountedRef.current) return
            setItems(prev => prev.filter(current => current.sessionId !== id))
            setTotal(prev => Math.max(0, prev - 1))
            setConfirm(null)
            if (editing !== null && editing.sessionId === id) setEditing(null)
            if (deleteWorkspaceFiles && result && result.workspaceDeleted === true) {
              setNotice({ tone: 'success', text: tf('deletedFilesNotice', { title: item.title || tf('untitled') }) })
            } else {
              setNotice({ tone: 'success', text: tf('deletedNotice', { title: item.title || tf('untitled') }) })
            }
          } catch (error) {
            if (!mountedRef.current) return
            if (deleteWorkspaceFiles && error && error.code === 'conversation-tidy/workspace-shared') {
              setConfirm({
                kind: 'delete',
                item,
                deleteWorkspaceFiles: true,
                sharedWarning: true,
                message: (error && error.message) || '',
              })
              return
            }
            fail(error)
          } finally {
            if (mountedRef.current) setBusyId('')
          }
        }

        const runBatch = async (specifiedTargets) => {
          if (busyId !== '' || (batch !== null && batch.running)) return
          const targets = Array.isArray(specifiedTargets) ? specifiedTargets.slice() : batchTargets.slice()
          if (targets.length === 0) return
          batchCancelRef.current = false
          setBatch({ running: true, done: 0, total: targets.length, ok: 0, failed: 0 })
          setBatchFailures([])
          setNotice(null)
          let ok = 0
          let failed = 0
          const failures = []
          for (const target of targets) {
            if (!mountedRef.current || batchCancelRef.current) break
            try {
              const result = await callApi('refreshTitle', { sessionId: target.sessionId })
              ok += 1
              if (mountedRef.current) {
                setItems(prev => prev.map(current => current.sessionId === target.sessionId
                  ? { ...current, title: result.title, titleSource: 'user', titleProvider: null, flags: [] }
                  : current))
              }
            } catch (error) {
              failed += 1
              failures.push({
                sessionId: target.sessionId,
                title: target.title || '',
                message: (error && error.message) || tf('requestFailed'),
              })
            }
            if (mountedRef.current) {
              setBatch(prev => prev === null ? prev : { ...prev, done: ok + failed, ok, failed })
            }
          }
          if (!mountedRef.current) return
          const cancelled = batchCancelRef.current
          setBatchFailures(failures)
          setBatch(null)
          setNotice({
            tone: failed > 0 ? 'warn' : 'success',
            text: tf('batchDone', { ok, failed }) + (cancelled ? ' ' + tf('batchStopped') : ''),
          })
          setReloadKey(value => value + 1)
        }
        const stopBatch = () => { batchCancelRef.current = true }
        const retryFailures = () => {
          if (busyId !== '' || (batch !== null && batch.running) || batchFailures.length === 0) return
          runBatch(batchFailures.map(failure => ({ sessionId: failure.sessionId, title: failure.title })))
        }

        const openSplit = async (item) => {
          if (busyId !== '' || (batch !== null && batch.running)) return
          setConfirm(null)
          setNotice(null)
          const sessionId = item.sessionId
          setView({
            mode: 'split',
            loading: true,
            sessionId,
            detail: null,
            error: '',
            loadError: '',
            locked: false,
            boundaryIndex: null,
            atSeq: null,
            titleA: '',
            titleB: '',
            archiveSource: true,
            submitting: false,
            result: null,
          })
          try {
            const detail = await callApi('detail', { sessionId })
            if (!mountedRef.current) return
            setView((current) => {
              if (current.mode !== 'split' || current.sessionId !== sessionId) return current
              const recommended = detail.recommended
              return {
                ...current,
                loading: false,
                detail,
                boundaryIndex: recommended ? recommended.index : null,
                atSeq: recommended ? recommended.atSeq : null,
                titleA: recommended ? recommended.titleA : '',
                titleB: recommended ? recommended.titleB : '',
              }
            })
          } catch (error) {
            if (!mountedRef.current) return
            setView((current) => current.mode === 'split' && current.sessionId === sessionId
              ? { ...current, loading: false, loadError: (error && error.message) || tf('requestFailed') }
              : current)
          }
        }

        const selectBoundary = (index) => {
          setView((current) => {
            if (current.mode !== 'split' || current.detail === null) return current
            const detail = current.detail
            const segment = detail.segments[index]
            if (segment === undefined) return current
            const candidate = (detail.candidates || []).find(entry => entry.index === index)
            const defaults = (detail.splitDefaults || [])[index]
            const prefix = detail.segments.slice(0, index)
            const firstTitle = prefix.length > 0 ? (prefix.find(entry => entry.suggestedTitle)?.suggestedTitle || '') : ''
            return {
              ...current,
              boundaryIndex: index,
              atSeq: segment.atSeq,
              titleA: candidate ? candidate.titleA : (defaults?.titleA || firstTitle),
              titleB: candidate ? candidate.titleB : (defaults?.titleB || (segment.suggestedTitle || '')),
              error: current.locked ? current.error : '',
            }
          })
        }

        const submitSplit = async () => {
          if (view.mode !== 'split' || view.atSeq === null || view.submitting || view.locked) return
          const sessionId = view.sessionId
          const atSeq = view.atSeq
          const titleA = view.titleA
          const titleB = view.titleB
          const archiveSource = view.archiveSource
          setView(current => current.mode === 'split' ? { ...current, submitting: true, error: '' } : current)
          try {
            const result = await callApi('split', { sessionId, atSeq, titleA, titleB, archiveSource })
            if (!mountedRef.current) return
            setView(current => current.mode === 'split' && current.sessionId === sessionId
              ? { ...current, submitting: false, result }
              : current)
            setReloadKey(value => value + 1)
          } catch (error) {
            if (!mountedRef.current) return
            setView(current => current.mode === 'split' && current.sessionId === sessionId
              ? { ...current, submitting: false, error: (error && error.message) || tf('requestFailed'), locked: true }
              : current)
          }
        }

        const backToList = () => { setConfirm(null); setView({ mode: 'list' }); setNotice(null); setReloadKey(value => value + 1) }
        const handleOpen = (sessionId) => {
          try { navigate(sessionId) } catch { /* navigation is owned by the host */ }
        }

        const p = {
          items,
          filtered,
          total,
          truncated,
          loading,
          loadError,
          query,
          setQuery,
          onlyFlagged,
          setOnlyFlagged,
          includeArchived,
          setIncludeArchived,
          providerActive,
          batch,
          batchFailures,
          setBatchFailures,
          batchTargets,
          busyId,
          editing,
          setEditing,
          confirm,
          setConfirm,
          notice,
          setNotice,
          view,
          setView,
          refreshList,
          startEdit,
          cancelEdit,
          saveEdit,
          refreshOne,
          archiveOne,
          acceptArchive,
          unarchiveOne,
          askDelete,
          acceptDelete,
          runBatch,
          retryFailures,
          stopBatch,
          openSplit,
          selectBoundary,
          submitSplit,
          backToList,
          handleOpen,
        }
        return h(React.Fragment, null,
          h('style', null, CSS),
          h('div', { className: 'ct-root' },
            h('div', { className: 'ct-shell' },
              view.mode === 'split' ? renderSplit(p) : renderList(p)
            )
          )
        )
      }

      return { Panel, SidebarIcon, HeaderButton }
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'conversation-tidy: dictionaries')
      const t = ctx.locale.bind(NS)

      let openSession = null
      ctx.inject(['uiWorkspace'], (scoped) => {
        openSession = (sessionId) => scoped.uiWorkspace.openSession(sessionId)
        scoped.effect(() => () => { openSession = null })
      })
      const navigate = (sessionId) => {
        if (typeof openSession === 'function') {
          try {
            openSession(sessionId)
          } catch (error) {
            console.warn('[conversation-tidy] open session failed', error)
          }
        }
      }
      const { Panel, SidebarIcon, HeaderButton } = createComponents(t, navigate)

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
      }, Panel))

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 20,
        label: () => t('nav'),
        locale: NS,
      }, SidebarIcon))

      ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'conversation-tidy-title',
        order: 20,
        locale: NS,
      }, HeaderButton))

      ctx.inject(['commandUi', 'layout'], (scoped) => {
        try {
          scoped.effect(() => scoped.commandUi.register({
            name: 'tidy',
            label: () => t('commandLabel'),
            description: () => t('commandDescription'),
            icon: SidebarIcon,
            available: () => true,
            ui: {
              kind: 'action',
              run() {
                try {
                  scoped.layout.selectPanel(PANEL_ID)
                } catch (error) {
                  console.warn('[conversation-tidy] open panel failed', error)
                }
              },
            },
          }), 'conversation-tidy: /tidy command')
        } catch (error) {
          console.warn('[conversation-tidy] command not registered', error)
        }
      })

      ctx.inject(['layout'], (scoped) => {
        scoped.effect(() => () => {
          try {
            const info = scoped.layout.panelInfo
            const active = info && typeof info.getSnapshot === 'function'
              ? info.getSnapshot().activePanelId
              : undefined
            if (active === PANEL_ID) scoped.layout.selectPanel(null)
          } catch {
            // the frame may already be disposed
          }
        }, 'conversation-tidy: restore panel selection')
      })
    }

    return { inject: ['locale', 'slots'], apply }
  },
})
