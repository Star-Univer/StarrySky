document.addEventListener('DOMContentLoaded', () => {
  const { element } = window.StarSiteTools;
  const main = document.querySelector('main');
  const page = decodeURIComponent(location.pathname.split('/').pop());
  const definitions = {
    '天文学-天文摄影.html': {
      title: '摄影计算器',
      fields: [['焦距（mm）', 50], ['裁切系数', 1], ['传感器宽度（mm）', 36], ['传感器高度（mm）', 24]],
      calculate: ([focal, crop, width, height]) => {
        const angle = size => 2 * Math.atan(size / (2 * focal)) * 180 / Math.PI;
        return `500 法则曝光参考 ${(500 / (focal * crop)).toFixed(1)} 秒。视场约 ${angle(width).toFixed(1)}° × ${angle(height).toFixed(1)}°。`;
      }
    },
    '天文学-天体力学.html': {
      title: '开普勒周期计算器',
      fields: [['轨道半长轴（AU）', 1], ['中心天体质量（太阳质量）', 1]],
      calculate: ([axis, mass]) => `公转周期约 ${Math.sqrt(axis ** 3 / mass).toFixed(3)} 年。`
    },
    '天文学-宇宙学.html': {
      title: '低红移距离估算',
      fields: [['红移 z（小于 0.1）', 0.01], ['哈勃常数（km/s/Mpc）', 70]],
      calculate: ([redshift, hubble]) => redshift >= 0.1 ? '请输入小于 0.1 的红移。' :
        `近似退行速度 ${(299792.458 * redshift).toFixed(0)} km/s，距离 ${(299792.458 * redshift / hubble).toFixed(1)} Mpc。`
    }
  };
  const definition = definitions[page];
  if (!main || !definition) return;
  const section = element('section', '', 'site-calculator');
  section.append(element('h2', definition.title));
  const form = element('form');
  const inputs = definition.fields.map(([label, initial]) => {
    const field = element('label', label);
    const input = element('input');
    input.type = 'number';
    input.min = '0.000001';
    input.step = 'any';
    input.required = true;
    input.value = initial;
    field.append(input);
    form.append(field);
    return input;
  });
  const output = element('p');
  output.setAttribute('aria-live', 'polite');
  function calculate() {
    if (form.checkValidity()) output.textContent = definition.calculate(inputs.map(input => Number(input.value)));
  }
  form.addEventListener('input', calculate);
  form.addEventListener('submit', event => { event.preventDefault(); calculate(); });
  section.append(form, output);
  main.append(section);
  calculate();
});
