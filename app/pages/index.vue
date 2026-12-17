<script setup lang="ts">
const { phase } = useGame()

const hint = computed(() => {
  switch (phase.value) {
    case 'ready': return 'ຕັ້ງຈິດອະທິຖານ ແລ້ວກົດເລີ່ມສັ່ນ'
    case 'shake': return 'ສັ່ນມືຖື ຫຼື ເລື່ອນເມົ້າໄປມາ'
    case 'done': return 'ໄດ້ເລກແລ້ວ ແຕະເພື່ອສັ່ນໃໝ່ ຂໍເລກອີກຄັ້ງ'
    default: return 'ກຳລັງເປີດກ້ານສ່ຽງຊີ...'
  }
})
</script>

<template>
  <div class="app">
    <SiamSee class="app__game" />
    <div class="panel">
      <p class="status" role="status">{{ hint }}</p>
    </div>
  </div>
</template>

<style scoped>
.app {
  position: fixed;
  inset: 0;
  overflow: hidden;
  /* กว้างไม่เกินฉากเกม (สัดส่วน 1449:2576) แต่ไม่แคบจนปุ่มเบียดกัน */
  --frame: clamp(300px, calc(100dvh * 1449 / 2576), 480px);
  --bar-u: min(100vw, var(--frame));
  --bar-fs: clamp(0.875rem, calc(var(--bar-u) * 0.042), 1.125rem);
}
.app__game {
  height: 100%;
}
.panel {
  position: absolute;
  inset: auto 0 0;
  width: min(100%, var(--frame));
  margin: 0 auto;
}
.status {
  margin: 0;
  padding: 14px 12px calc(env(safe-area-inset-bottom) + 14px);
  border-radius: 16px;
  background: rgb(0 0 0 / 0.5);
  color: var(--beige);
  font-size: var(--bar-fs);
  text-align: center;
}
</style>
