# BeerCSS Overlays, Feedback & JavaScript

> Source: [beercss/llms.md](https://github.com/beercss/beercss/blob/main/llms.md) (BeerCSS v5.0.3)

## Contents

- Dialog
- Menu
- Overlay
- Snackbar
- Tooltip
- Progress
- Badge
- Javascript

---

## Dialog

Dialogs inform users about a task and can contain critical information, required decisions, involve multiple tasks, provide access to destinations in your app and contain a small forms to submit.

### Element

```html
<dialog>...</dialog>
```

### Most used helpers

**Colors**

fill, primary-container, secondary-container, tertiary-container

**Forms**

modal, border, round, no-round, left-round, right-round, top-round, bottom-round

**Paddings**

padding, no-padding, tiny-padding, small-padding, medium-padding, large-padding

**Positions**

left, right, top, bottom

**Elevates**

elevate, no-elevate, small-elevate, medium-elevate, large-elevate

**Sizes**

small, medium, large, max

**Triggers**

active

### Example

```html
<dialog>
  <h5>Title</h5>
  <p>Content of dialog</p>
  <nav>
    <button>Cancel</button>
    <button>Confirm</button>
  </nav>
</dialog>
```

### Triggers 

##### To open/close a dialog

##### Method 1

Add/remove `active` class on dialog.

```html
<dialog class="active">
  <h5>Title</h5>
  <p>Content of dialog</p>
  <nav>
    <button>Cancel</button>
    <button>Confirm</button>
  </nav>
</dialog>
```

##### Method 2

Using [HTML dialog element](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog).

```html
<dialog id="dialog">
  <h5>Title</h5>
  <p>Content of dialog</p>
  <nav>
    <button>Cancel</button>
    <button>Confirm</button>
  </nav>
</dialog>
```

```js
document.querySelector('#dialog').show(); // open
document.querySelector('#dialog').showModal(); // open as modal
document.querySelector('#dialog').close(); // close
```

##### Method 3

Add `data-ui="dialog-selector"` attribute on elements.

```html
<button data-ui="#dialog">Open dialog</button>

<dialog id="dialog">
  <h5>Title</h5>
  <p>Content of dialog</p>
  <nav>
    <button data-ui="#dialog">Cancel</button>
    <button data-ui="#dialog">Confirm</button>
  </nav>
</dialog>
```

##### Method 4

Call `ui("dialog-selector")`

```html
<dialog id="dialog">
  <h5>Title</h5>
  <p>Content of dialog</p>
  <nav>
    <button>Cancel</button>
    <button>Confirm</button>
  </nav>
</dialog>
```

```js
ui('#dialog');
```

##### Method 5

Using [Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API).

```html
<button popovertarget="dialog">Button</button>

<dialog id="dialog" popover>
  <h5>Title</h5>
  <p>Content of dialog</p>
  <nav>
    <button>Cancel</button>
    <button>Confirm</button>
  </nav>
</dialog>
```

```js
document.querySelector('#dialog').hidePopover(); // hide
document.querySelector('#dialog').showPopover(); //show
document.querySelector('#dialog').togglePopover(); // toggle
```

---

## Menu

Menus display a list of choices on temporary surfaces.

### Element

```html
<...>
  <menu>
    <li>...</li>
  </menu>
</...>
```

### Most used helpers

**Forms**

border, group

**Positions**

left, right, top, bottom

**Sizes**

wrap, no-wrap, min, max

**Spaces**

space, no-space, tiny-space, small-space, medium-space, large-space, extra-space

**Triggers**

active

### Example

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu>
    <li>Item</li>
    <li>Item</li>
    <li>Item</li>
  </menu>
</div>
```

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu>
    <li>
      <a href="#">Item</a>
    </li>
    <li>
      <a href="#">Item</a>
    </li>
    <li>
      <a href="#">Item</a>
    </li>
  </menu>
</div>
```

### Multilevel menu example

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu>
    <li>
      <span>Item</span>
      <menu>
        <li>Item</li>
        <li>Item</li>
        <li>Item</li>
      </menu>
    </li>
  </menu>
</div>
```

### Grouped menu example

The grouped menu was designed to place any element inside it. The `<menu>` is transparent and has a little space on top/bottom. The `<li>` is transparent and hasn't all styles from default version.

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu class="group">
    <li>
      <menu>
        <li>Item</li>
        <li>Item</li>
        <li>Item</li>
      </menu>
    </li>
    <li>
      <menu>
        <li>Item</li>
        <li>Item</li>
        <li>Item</li>
      </menu>
    </li>
  </menu>
</div>
```

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu class="group">
    <li>
      <button>Button</button>
    </li>
    <li>
      <button>Button</button>
    </li>
    <li>
      <button>Button</button>
    </li>
  </menu>
</div>
```

### Triggers 

##### To open/close a menu

##### Method 1

Add/remove `active` class on menu.

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu class="active">
    <li>Item</li>
    <li>Item</li>
    <li>Item</li>
  </menu>
</div>
```

##### Method 2

Add `data-ui="menu-selector"` attribute on elements.

```html
<div data-ui="#menu">
  <button>
    <span>Button</span>
  </button>
  <menu id="menu">
    <li>Item</li>
    <li>Item</li>
    <li>Item</li>
  </menu>
</div>
```

##### Method 3

Call `ui("menu-selector")`.

```html
<div>
  <button>
    <span>Button</span>
  </button>
  <menu id="menu">
    <li>Item</li>
    <li>Item</li>
    <li>Item</li>
  </menu>
</div>
```

```js
ui('#menu');
```

---

## Overlay

Overlays block user screen and can express an unspecified wait time.

### Element

```html
<div class="overlay">...</div>
```

### Most used helpers

**Alignments**

left-align, right-align, center-align, top-align, bottom-align, middle-align

**Forms**

blur, small-blur, medium-blur, large-blur

**Triggers**

active

### Example

```html
<div class="overlay center-align middle-align">
  <progress class="circle"></progress>
</div>
```

### Triggers 

##### To show/hide a overlay

##### Method 1

Add/remove `active` class on overlay.

```html
<div class="overlay center-align middle-align active">
  <progress class="circle"></progress>
</div>
```

##### Method 2

Add `data-ui="overlay-selector"` attribute on elements.

```html
<button data-ui="#overlay">Show overlay</button>

<div class="overlay center-align middle-align" id="overlay">
  <progress class="circle"></progress>
</div>
```

##### Method 3

Call `ui("overlay-selector")`.

```html
<div class="overlay center-align middle-align" id="overlay">
  <progress class="circle"></progress>
</div>
```

```js
ui('#overlay');
```

---

## Snackbar

Snackbars provide brief messages about app processes at bottom or top of the screen. It's not recommended to show two or more snackbars at same time. Snackbars appear without warning, and don't require user interaction. It's recommended that they disappear from the screen after a minimum of four seconds, and a maximum of ten seconds.

### Element

```html
<div class="snackbar">...</div>
```

### Most used helpers

**Positions**

top, bottom

**Triggers**

active

### Example

```html
<div class="snackbar">
  <i>warning</i>
  <span>I'm a snackbar</span>
</div>
```

### Triggers 

##### To open/close a menu

##### Method 1

Add/remove `active` class on snackbar.

```html
<div class="snackbar active">
  <i>warning</i>
  <span>I'm a snackbar</span>
</div>
```

##### Method 2

Add `data-ui="snackbar-selector"` attribute on elements.

```html
<button data-ui="#snackbar">Open</button>

<div class="snackbar" id="snackbar">
  <i>warning</i>
  <span>I'm a snackbar</span>
</div>
```

##### Method 3

Call `ui("#snackbar-selector", millisecondsToHide)`. The default value for millisecondsToHide is 6000.

```html
<div class="snackbar" id="snackbar">
  <i>warning</i>
  <span>I'm a snackbar</span>
</div>
```

```js
ui("#snackbar"); // deafult timeout of 6000 milliseconds
ui("#snackbar", 3000); // custom timeout of 3000 milliseconds
```

##### Method 4

Using [Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API).

```html
<button popovertarget="snackbar">Button</button>

<div class="snackbar" id="snackbar" popover>
  <i>warning</i>
  <span>I'm a snackbar</span>
</div>
```

```js
document.querySelector('#snackbar').hidePopover(); // hide
document.querySelector('#snackbar').showPopover(); //show
document.querySelector('#snackbar').togglePopover(); // toggle
```

---

## Tooltip

Tooltips displays informative text when users hover over, focus on, or tap an element.

### Element

```html
<...>
  <div class="tooltip">...</div>
</...>
```

### Most used helpers

**Positions**

left, right, top, bottom

**Sizes**

max

### Example

```html
<button>
  <span>Button</span>
  <span class="tooltip">I'm a tooltip</span>
</button>

<div>
  <button>
    <span>Button</span>
  </button>
  <div class="tooltip">I'm a tooltip</div>
</div>
```

---

## Progress

Progress display the length of a process or an unspecified wait time.

### Element

```html
<progress>...</progress>
```

### Most used helpers

**Forms**

circle, wavy, indeterminate

**Sizes**

small, medium, large, max

### Linear example

```html
<progress></progress>
<progress value="25" max="100"></progress>
```

```html
<progress class="wavy"></progress>
<progress class="wavy" value="25" max="100"></progress>
```

### Circular example

```html
<progress class="circle"></progress>
<progress class="circle" value="25" max="100"></progress>
```

```html
<progress class="circle wavy"></progress>
<progress class="circle wavy" value="25" max="100"></progress>
```

### Custom examples

```html
<article>
  <progress class="max" value="25" max="100"></progress>
  <h5>Title</h5>
</article>

<article>
  <h5>Title</h5>
  <progress class="max" value="25" max="100"></progress>
</article>
```

---

## Badge

Badges are generally used to emphasize some elements and they are placed in element corners.

### Element

```
<...>
  <div class="badge">...</div>
</...>
```

### Most used helpers

**Colors**

fill, primary, secondary, tertiary

**Forms**

none, border, circle, square, round, no-round, left-round, right-round, top-round, bottom-round

**Positions**

left, right, top, bottom

**Sizes**

min

### Example

```html
<button class="circle">
  <i>home</i>
  <div class="badge">10</div>
</button>

<a class="chip circle">
  <i>home</i>
  <div class="badge">10</div>
</a>
```

---

## Javascript

The JS file of Beer CSS is almost optional. Basically is a JS helper for the dynamic theme and the trigger of elements. It is highly recommended to use it, because you save a lot of JS code using it.

### The dynamic theme

```js
// get mode
ui("mode")

// set mode
ui("mode", "light|dark|auto");

// get theme
await ui("theme")

// set theme
await ui("theme", "color|blob|file|url");
```

### The trigger of elements

#### The ui function

The `ui` function has the intent to add/remove the `active` helper from elements. You will call the same function to open/close, show/hide or activate/not activate elements. For example, when you call `ui("dialog")` if the dialog is open, then it will close (and vice versa).

```js
ui("dialog|menu|overlay|page|snackbar");
```

#### The data-ui attribute

The `data-ui` attribute has the intent to trigger elements with just HTML. It follows the same logic of the `ui` function. By default, all `data-ui` elements will be triggered on click event.

```html
<button data-ui="#dialog">...</button>
<dialog id="dialog">...</dialog>

<button data-ui="#menu">...</button>
<menu id="menu">...</menu>

<button data-ui="#overlay">...</button>
<div class="overlay" id="overlay">...</div>

<button data-ui="#snackbar">...</button>
<div class="snackbar" id="snackbar">...</div>

<div class="tabs">
  <a data-ui="#page1">...</a>
  <a data-ui="#page2">...</a>
</div>
<div class="page" id="page1">...</div>
<div class="page" id="page2">...</div>
```

### Why the JS file is almost optional?

There are 2 use cases that the JS file is required. When you have a `slider` element (we can't update the slider value without JS). And when you have a `textarea` element (we can't auto resize a textarea without JS). In the future, we will try to leave the JS file fully optional.

---
