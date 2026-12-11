(() => {
  const byId = id => document.getElementById('z-' + id)
  const area = byId('area')
  const rate = byId('rate')
  const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
  function price() {
    const total = area.valueAsNumber * rate.valueAsNumber
    byId('sf').textContent = area.valueAsNumber.toLocaleString('en-US') + ' SF'
    byId('psf').textContent = '$' + rate.valueAsNumber.toFixed(2) + '/SF'
    byId('annual').textContent = dollars.format(total)
    byId('month').textContent = dollars.format(total / 12)
  }
  const examples = [
    ['“We need 20,000 SF in Riviera Beach by June.”','Tenant search · 20,000 SF · Riviera Beach','Zach reviews loading and power requirements before sending a shortlist.'],
    ['“Could someone quote a repair in Jupiter on Friday?”','Service request · Jupiter · Friday','The dispatcher confirms the repair type and checks availability before calling back.'],
    ['“Our lease ends in six months. Should we move?”','Renewal review · Six months remaining','Zach checks the notice deadline and compares renewal costs with moving expenses.']
  ]
  function render() {
    const example = examples[byId('example').selectedIndex]
    if (example) ['input','result','step'].forEach((field,i) => { byId(field).textContent = example[i] })
  }
  area.addEventListener('input',price)
  rate.addEventListener('input',price)
  byId('example').addEventListener('change',render)
  window.addEventListener('pageshow', () => { price(); render() })
})()
