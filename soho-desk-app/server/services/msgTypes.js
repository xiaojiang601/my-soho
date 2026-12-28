/**
 * 消息类型目录（服务端为唯一事实来源，前端通过 /api/inbox/capabilities 拉取）。
 *
 * 为什么要统一：WhatsApp Cloud API 与 Messenger 支持的类型并不一致，
 * 前端不该自己猜「这个会话能不能发语音」，一律问服务端要能力表。
 *
 * 归一化原则：把两个渠道各自的原始 type 一律映射到本文件的 kind，
 * 这样库里存的是稳定枚举，前端渲染只认 kind，不认渠道。
 */

/** 归一化后的消息种类 */
export const KINDS = {
  text: { label: '文本', icon: 'chat' },
  image: { label: '图片', icon: 'image' },
  video: { label: '视频', icon: 'video' },
  audio: { label: '语音', icon: 'mic' },
  document: { label: '文件', icon: 'doc' },
  sticker: { label: '贴纸', icon: 'sticker' },
  location: { label: '位置', icon: 'pin' },
  contact: { label: '名片', icon: 'user' },
  contacts: { label: '名片集', icon: 'user' },
  button: { label: '按钮回复', icon: 'click' },
  interactive: { label: '交互回复', icon: 'click' },
  reaction: { label: '表情回应', icon: 'emoji' },
  order: { label: '订单', icon: 'cart' },
  template: { label: '模板消息', icon: 'doc' },
  system: { label: '系统提示', icon: 'info' },
  unsupported: { label: '暂不支持的类型', icon: 'help' },
};

/** 通过链接外发（不是本地上传）的媒体类型 → WhatsApp 的 link 发送体 */
export const MEDIA_KINDS = ['image', 'video', 'audio', 'document', 'sticker'];

/** 能承载文字备注（caption）的类型 */
export const CAPTION_KINDS = ['image', 'video', 'document'];

/** 单文件上限：WhatsApp 图片 5MB / 视频 16MB / 音频 16MB / 文档 100MB；Messenger 统一按 25MB 卡 */
export const MAX_BYTES = {
  image: 5 * 1024 * 1024,
  video: 16 * 1024 * 1024,
  audio: 16 * 1024 * 1024,
  document: 100 * 1024 * 1024,
  sticker: 1 * 1024 * 1024,
};

/** 允许的扩展名 → MIME（上传校验用，同时决定 kind） */
export const EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.3gp': 'video/3gpp',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.amr': 'audio/amr',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
  '.weba': 'audio/webm',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
};

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const AUDIO_EXT = ['.mp3', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.amr', '.wav', '.webm', '.weba'];
const VIDEO_EXT = ['.mp4', '.3gp', '.mov'];

/** MIME → 常用扩展名（入站媒体 Meta 不总给 filename，落盘时补上扩展名） */
export const MIME_EXT = {
  'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif',
  'video/mp4': '.mp4', 'video/3gpp': '.3gp', 'video/quicktime': '.mov',
  'audio/mpeg': '.mp3', 'audio/ogg': '.ogg', 'audio/opus': '.opus', 'audio/mp4': '.m4a',
  'audio/aac': '.aac', 'audio/amr': '.amr', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
  'audio/webm': '.webm',
  'application/pdf': '.pdf', 'text/csv': '.csv', 'text/plain': '.txt', 'application/zip': '.zip',
};

/** 按 MIME 取扩展名（带 ;codecs=... 也能匹配） */
export function extOfMime(mime) {
  const base = String(mime || '').toLowerCase().split(';')[0].trim();
  if (MIME_EXT[base]) return MIME_EXT[base];
  const sub = base.split('/')[1] || '';
  return sub ? `.${sub.replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin'}` : '';
}

/** 文件大小上限（字节） */
export function maxBytesOf(kind) {
  return MAX_BYTES[kind] || MAX_BYTES.document;
}

/** 按 MIME 推断 kind（入站媒体下载后 Meta 不总给 filename，只能靠 mime） */
export function kindOfMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.startsWith('image/')) return m === 'image/webp' ? 'sticker' : 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  return 'document';
}

/** 按扩展名推断 kind */
export function kindOfExt(ext) {
  const e = String(ext || '').toLowerCase();
  if (IMAGE_EXT.includes(e)) return 'image';
  if (AUDIO_EXT.includes(e)) return 'audio';
  if (VIDEO_EXT.includes(e)) return 'video';
  return 'document';
}

/** 各渠道支持的能力表：前端据此决定工具栏里出现哪些按钮 */
export function capabilitiesOf(channel) {
  const base = {
    text: true,
    template: false,
    image: false,
    video: false,
    audio: false,
    document: false,
    audioAsVoice: false,
    location: false,
    contact: false,
    sticker: false,
    reaction: false,
    caption: false,
    interactive: false,
    windowHours: 0,
  };
  if (channel === 'waweb') return {...base,image:true,video:true,audio:true,document:true,caption:true,audioAsVoice:true};
  if (channel === 'whatsapp') {
    return {
      ...base,
      template: true,
      image: true,
      video: true,
      audio: true,
      document: true,
      audioAsVoice: true,
      location: true,
      contact: true,
      sticker: true,
      reaction: true,
      caption: true,
      interactive: true,
      windowHours: 24,
      note: '文本/媒体/位置/名片/交互按钮在客户最后发言后 24 小时内可发；超出窗口只能用已审核的模板消息唤回。',
    };
  }
  if (channel === 'messenger') {
    return {
      ...base,
      image: true,
      video: true,
      audio: true,
      document: true,
      location: true,
      contact: true,
      caption: true,
      windowHours: 24,
      note: 'Messenger 媒体按可公开访问的 URL 发送；位置以坐标链接发出；同样受 24 小时标准消息窗口约束。',
    };
  }
  // 其他渠道（手工录入）不作限制
  return { ...base, text: true, image: true, video: true, audio: true, document: true, location: true, contact: true, caption: true };
}

export function humanSize(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(0)} KB`;
  return `${(v / 1024 ** 2).toFixed(1)} MB`;
}
