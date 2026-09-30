<script setup>
const links = [
  { title: 'Github', href: 'https://github.com/qzmlgfj' },
  { title: 'AskMe', href: 'https://askme.antrol.xyz/' },
  { title: 'Markdown Editor', href: 'https://md.antrol.xyz/' },
  { title: 'E-Mail', href: 'mailto:admin@antrol.xyz' },
]
</script>

<template>
  <nav class="column menu" aria-label="个人链接">
    <a
      v-for="l in links"
      :key="l.title"
      class="link"
      :href="l.href"
      :target="l.href.startsWith('http') ? '_blank' : undefined"
      rel="noopener"
    >
      <span class="title">{{ l.title }}</span>
    </a>
  </nav>
</template>

<style scoped>
.menu {
  display: flex;
  flex-direction: column;
  gap: clamp(28px, 5vh, 48px);
}
.link {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  font-size: 32px;
  font-weight: 500;
  line-height: 44px;
  position: relative;
  padding-bottom: 6px;
}
.link::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  height: 4px;
  width: 100%;
  background: var(--accent);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.3s steps(6);
}
.link:hover, .link:focus-visible { color: var(--accent); }
.link:hover::after,
.link:focus-visible::after { transform: scaleX(1); }
.link:focus-visible { outline: none; }

@media (max-width: 768px) {
  .menu {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 16px;
    padding-top: 12px;
    border-top: 1px solid color-mix(in srgb, var(--ink-soft) 28%, transparent);
  }
  .link {
    width: 100%;
    min-height: 44px;
    padding-bottom: 0;
    font-size: 18px;
    line-height: 28px;
  }
  .link::after { height: 1px; }

}

</style>
