import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { DialogRoot, DialogTrigger, DialogPortal, DialogContent, DialogTitle } from 'reka-ui'

describe('reka-ui component library', () => {
  it('mounts a Dialog primitive and renders trigger text', () => {
    const wrapper = mount(
      defineComponent({
        setup() {
          const open = ref(false)
          return () =>
            h(DialogRoot, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }, {
              default: () => [
                h(DialogTrigger, null, { default: () => 'Open dialog' }),
              ],
            })
        },
      }),
      { attachTo: document.body },
    )

    expect(wrapper.text()).toContain('Open dialog')
  })

  it('exposes DialogContent and DialogTitle without import errors', () => {
    expect(DialogContent).toBeDefined()
    expect(DialogTitle).toBeDefined()
    expect(DialogPortal).toBeDefined()
  })
})
