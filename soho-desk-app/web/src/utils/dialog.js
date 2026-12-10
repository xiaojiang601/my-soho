/**
 * 全局交互提示：统一走 Element Plus，不再用原生 alert / confirm / prompt。
 *
 * 为什么要有这一层而不是各处直接调 ElMessageBox：
 *  1. 原生的 confirm 是阻塞式，返回 boolean；ElMessageBox 是 Promise，且「取消」时
 *     会 reject。散落着写 try/catch 很容易漏，漏了就是一个未捕获的 Promise 异常。
 *  2. 危险操作（删除、清空）需要统一的红按钮 + 默认聚焦到「取消」，避免顺手回车就把数据删了。
 *  3. 提示文案的措辞与按钮用语全站一致，改一次就全改。
 *
 * 用法：
 *   if (!(await confirmAsk('删除客户？'))) return;
 *   if (!(await confirmDelete(`删除「${name}」？`, { detail: '历史 PI 不会被删除。' }))) return;
 */
import { ElMessageBox, ElMessage } from 'element-plus';
import 'element-plus/es/components/message-box/style/css';
import 'element-plus/es/components/message/style/css';

/**
 * ElMessageBox 默认把焦点放在「确定」按钮上，于是打开弹窗后随手一个回车
 * 就把客户删了。这里在弹窗挂载后把焦点挪到「取消」。
 *
 * 时机说明：ElMessageBox 是命令式调用，弹窗要等下一个微任务才进 DOM，
 * 直接同步查一定查不到，所以用 setTimeout(0) 而不是 requestAnimationFrame
 * ——后者在标签页隐藏时不触发，可能永远等不到。
 */
function focusCancel() {
  setTimeout(() => {
    const box = document.querySelector('.ask-box');
    if (!box) return;
    const btns = [...box.querySelectorAll('.el-message-box__btns button')];
    const cancel = btns.find((b) => /取消|关闭|返回/.test(b.textContent.trim()))
      || btns.find((b) => !/el-button--primary/.test(b.className));
    if (cancel) cancel.focus();
  }, 0);
}

/**
 * 通用确认。取消 / 关闭 / 按 Esc 一律返回 false，不抛异常。
 *
 * @param {string} message 主文案，一行说清要做什么
 * @param {object} opts
 * @param {string} [opts.danger] 为 true 时确认按钮用红色
 * @returns {Promise<boolean>} 用户是否点了确认
 */
export async function confirmAsk(message, {
  title = '请确认',
  confirmText = '确定',
  cancelText = '取消',
  type = 'warning',
  danger = false,
  /** 补充说明，显示在主文案下方的小字 */
  detail = '',
} = {}) {
  // 主文案加粗、补充说明用小字弱化，避免两行黑字分不清主次。
  // 用 span 结构而不是 \n，这样换行交给 CSS，窄屏折行也正常。
  const html = detail
    ? `<div class="ask-main">${esc(message)}</div><div class="ask-sub">${esc(detail)}</div>`
    : `<div class="ask-main">${esc(message)}</div>`;

  try {
    focusCancel();
    await ElMessageBox.confirm(
      html,
      title,
      {
        dangerouslyUseHTMLString: true,
        confirmButtonText: confirmText,
        cancelButtonText: cancelText,
        type,
        // 让「取消」和「关闭」区分开：关闭走 catch，取消也走 catch，都返回 false
        distinguishCancelAndClose: true,
        // 删除等破坏性操作把确认按钮标红
        confirmButtonClass: danger ? 'ask-danger-btn' : '',
        customClass: 'ask-box',
      },
    );
    return true;
  } catch {
    return false;
  }
}

/** 文案里的 & < > 必须转义，否则客户名带尖括号会把 HTML 结构弄坏 */
function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * 删除类确认：红色确认按钮、默认聚焦取消、标题固定「确认删除」。
 * 比 confirmAsk 短，因为场景一致性已经由函数语义保证了。
 */
export function confirmDelete(what, { detail = '', confirmText = '删除' } = {}) {
  return confirmAsk(what, {
    title: '确认删除',
    confirmText,
    detail,
    type: 'warning',
    danger: true,
  });
}

/**
 * 破坏性操作确认（清空数据、重置等）：文案更重，按钮更红。
 */
export function confirmDanger(message, { title = '危险操作', confirmText = '继续', detail = '' } = {}) {
  return confirmAsk(message, {
    title,
    confirmText,
    detail,
    type: 'error',
    danger: true,
  });
}

/**
 * 轻提示。签名与旧的 showToast(message, type) 完全一致，因此可以把
 * `import { showToast as toast } from '../../stores/toast.js'`
 * 换成 `import { toast } from '../../utils/dialog.js'`，调用处一行不用改。
 *
 * type: 'ok' | 'error' | 'warn' | 'info'（沿用项目原有叫法，内部映射到 ElMessage）
 */
const MSG_TYPE = { ok: 'success', error: 'error', warn: 'warning', warning: 'warning', info: 'info', success: 'success' };

export function toast(message, type = 'info') {
  if (!message) return;
  ElMessage({
    message,
    type: MSG_TYPE[type] || 'info',
    duration: type === 'error' ? 4200 : 2800,
    showClose: true,
    grouping: true,
  });
}
