/** 把后端给的字节流存成文件（导出 PDF 用） */

export function saveBlob(blob, filename = 'document.pdf') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 立刻 revoke 会让下载中断，留几秒等浏览器接手
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
