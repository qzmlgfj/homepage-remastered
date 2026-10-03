<script setup>
defineEmits(['name-click'])
</script>

<template>
  <section class="column profile">
    <div class="profile-header">
      <h1 class="name" @click="$emit('name-click')">
        Antrol<span class="cursor" aria-hidden="true" />
      </h1>
      <div id="profile-tools" />
    </div>

    <h2>Who's this guy</h2>
    <p>A lazy dog from a second-rate university, CS student.</p>
    <p>But now a CRUD boy😭.</p>

    <h2>Interests</h2>
    <ul>
      <li>Enjoy creating new projects and repositories, but never finish them.</li>
      <li>Front-end development, just a beginner.</li>
      <li>Making gadgets.</li>
      <li>Writing something in my personal <a href="https://blog.antrol.xyz/" target="_blank" rel="noopener noreferrer">blog</a>.</li>
    </ul>

    <h2>Recent plans</h2>
    <ul>
      <li>Write some introductory articles about Computer Science.</li>
    </ul>
  </section>
</template>

<style scoped>
.profile { max-width: 34rem; }
.profile-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }

.name {
  font-family: var(--font-brand);
  -webkit-font-smoothing: none;
  text-rendering: optimizeSpeed;
  font-size: 60px;
  font-weight: 400;
  line-height: 72px;
  margin-bottom: 2.2rem;
  cursor: pointer;
  user-select: none;
  touch-action: manipulation;
  display: inline-flex;
  align-items: flex-end;
  gap: 10px;
}
.cursor {
  width: 30px;
  height: 5px;
  margin-bottom: 11px;
  background: var(--accent);
  animation: blink 1.1s steps(1) infinite;
}
@keyframes blink { 50% { opacity: 0; } }

h2 {
  font-size: 20px;
  font-weight: 600;
  line-height: 32px;
  margin: 28px 0 8px;
}
h2::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 12px;
  vertical-align: 2px;
  background: var(--accent);
}

p, li {
  font-family: var(--font-sm);
  font-size: 16px;
  line-height: 28px;
  color: var(--ink-soft);
}
ul { list-style: none; }
p a, li a { text-decoration: underline; text-underline-offset: 3px; }
p a:hover, li a:hover { color: var(--accent); }
li { position: relative; padding-left: 20px; }
li::before {
  content: '-';
  position: absolute;
  left: 2px;
  color: var(--ink-soft);
}
@media (max-width: 768px) {
  .profile-header { margin-bottom: 8px; }
  .name { font-size: 48px; line-height: 60px; margin-bottom: 8px; }
  .cursor { height: 4px; width: 24px; margin-bottom: 9px; }
  h2 { font-size: 18px; line-height: 26px; margin: 16px 0 6px; }
  p, li { font-size: 15px; line-height: 23px; }
}
@media (max-width: 360px) {
  .name { font-size: 36px; line-height: 48px; }
  .cursor { width: 18px; height: 3px; margin-bottom: 7px; }
}
@media (max-width: 768px) and (max-height: 860px) {
  h2 { line-height: 24px; margin: 12px 0 4px; }
  p, li { font-size: 14px; line-height: 21px; }
}
</style>
