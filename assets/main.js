// Aparecer ao rolar
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
}, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
document.querySelectorAll('.rv').forEach((el) => io.observe(el))

// Prévia do projeto seguindo o mouse (só em telas com mouse)
const preview = document.querySelector('.preview')
const works = document.querySelectorAll('.work')
if (preview && works.length && matchMedia('(hover: hover) and (min-width: 861px)').matches) {
  const strip = preview.querySelector('.strip')
  let x = innerWidth / 2, y = innerHeight / 2, tx = x, ty = y, raf = 0
  const tick = () => {
    x += (tx - x) * 0.14; y += (ty - y) * 0.14
    preview.style.left = x + 'px'; preview.style.top = y + 'px'
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(tick) : 0
  }
  addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(tick) })
  works.forEach((w, i) => {
    w.addEventListener('mouseenter', () => { strip.style.transform = `translateY(-${i * 100}%)`; preview.classList.add('on') })
    w.addEventListener('mouseleave', () => preview.classList.remove('on'))
  })
}

// Hora local no rodapé
const clock = document.querySelector('[data-clock]')
if (clock) {
  const fmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
  const set = () => { clock.textContent = fmt.format(new Date()) }
  set(); setInterval(set, 30000)
}

// Botão "magnético"
document.querySelectorAll('[data-magnetic]').forEach((el) => {
  if (!matchMedia('(hover: hover)').matches) return
  el.addEventListener('mousemove', (e) => {
    const r = el.getBoundingClientRect()
    el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.35}px, ${(e.clientY - r.top - r.height / 2) * 0.35}px)`
  })
  el.addEventListener('mouseleave', () => { el.style.transform = '' })
})
