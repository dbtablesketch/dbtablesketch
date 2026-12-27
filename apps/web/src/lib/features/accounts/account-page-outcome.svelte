<script lang="ts">
  // What an account page says in place of its form, such as that a mail is on its way. It takes the
  // focus the form had, so a screen reader reads it and the keyboard goes on from here.
  let { text }: { text: string } = $props();

  function focusOnShow(paragraph: HTMLParagraphElement) {
    paragraph.focus();
  }
</script>

<p
  class="text-sm outline-none"
  tabindex="-1"
  data-testid="account-page-outcome"
  {@attach focusOnShow}
>
  {text}
</p>
