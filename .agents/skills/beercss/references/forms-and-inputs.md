# BeerCSS Forms & Inputs

> Source: [beercss/llms.md](https://github.com/beercss/beercss/blob/main/llms.md) (BeerCSS v5.0.3)

## Contents

- Button
- Input
- Textarea
- Select
- Checkbox
- Radio
- Switch
- Slider
- Chip

---

## Button

Buttons allow users to take actions, and make choices, with a single tap.

### Element

```
<button>...</button>
<a class="button">...</a>
```

### Most used helpers

**Colors**

fill, primary, secondary, tertiary

**Directions**

horizontal, vertical

**Forms**

border, circle, square, round, no-round, left-round, right-round, top-round, bottom-round, responsive, extend

**Sizes**

small, medium, large, extra

### Example

```html
<button>Button</button>

<button>
  <i>home</i>
  <span>Button</span>
</button>
```

### Responsive button example

The responsive button is a button that automatically adjusts with the width of your container.

```html
<button class="responsive">Button</button>

<button class="responsive">
  <i>home</i>
  <span>Button</span>
</button>
```

### FAB example

A floating action button (FAB) represents the primary action of a screen.

```html
<button class="circle extra">
  <i>home</i>
</button>
```

### Extended FAB example

The extended FAB is wider, and it includes a text label.

```html
<button class="extend circle">
  <i>home</i>
  <span>Button</span>
</button>
```

### FABs menu

The floating action button (FAB) menu opens from a FAB to display multiple related actions

```html
<...>
  <button class="circle extra">
    <i>Home</i>
  </button>
  <menu class="top transparent no-wrap">
    <li>
      <button>Button</button>
    </li>
    ...
  </menu>
</...>
```

### Icon button example

The transparent button is a button for navigation. The shape of button will be revealed on button actions. Combine with icons and images.

```html
<button class="transparent circle">
  <i>home</i>
</button>

<button class="transparent circle">
  <img class="responsive" src="/image.png">
</button>
```

### Button groups

Button groups organize buttons and add interactions between them.

```html
<nav class="group">
  <button class="left-round">Left</button>
  <button class="no-round">Center</button>
  <button class="right-round">Right</button>
</nav>
```


```html
<nav class="group connected">
  <button class="left-round">Left</button>
  <button class="no-round">Center</button>
  <button class="right-round">Right</button>
</nav>
```

### Split buttons

Split buttons open a menu to give people more options related to an action.

```html
<nav class="group split">
  <button class="left-round">Button</button>
  <button class="right-round">
    <i>keyboard_arrow_down</i>
  </button>
</nav>
```

---

## Input

Input fields let users enter and edit text.

### Element

```html
<div class="field">
  <input type="text">
</div>
```

### Most used helpers

**Forms**

label, border, round, fill, prefix, suffix

**Sizes**

small, medium, large, extra

**Triggers**

active

### Example

```html
<div class="field label">
  <input type="text">
  <label>Label</label>
</div>
```

### Icons example

```html
<div class="field label prefix">
  <i>search</i>
  <input type="text">
  <label>Label</label>
</div>
```

### Clickable icons example

```html
<div class="field label prefix">
  <a>
    <i>search</i>
  </a>
  <input type="text">
  <label>Label</label>
</div>
```

```html
<div class="field label prefix">
  <i class="front">search</i>
  <input type="text">
  <label>Label</label>
</div>
```

### Triggers

#### To up/down a label

##### Method 1

Add/remove `active` class on label/input (the JS file of beer do this automatically).

```html
<div class="field label">
  <input type="text" class="active">
  <label class="active">Label</label>
</div>
```

##### Method 2

Add `placeholder=" "` on input (a pure CSS solution).

```html
<div class="field label">
  <input type="text" placeholder=" ">
  <label>Label</label>
</div>
```

---

## Textarea

Textarea fields let users enter and edit long text.

### Element

If [textarea rows attribute](https://developer.mozilla.org/pt-BR/docs/Web/HTML/Reference/Elements/textarea#rows) is not defined, the textarea will auto resize automatically. It uses a pure CSS solution on all Chromium based browsers, except on Apple devices. Other browsers will use JS.

```html
<div class="field">
  <textarea></textarea>
</div>
```

```html
<div class="field">
  <textarea rows="10"></textarea>
</div>
```

### Most used helpers

**Forms**

label, border, round, fill, prefix, suffix

**Sizes**

small, medium, large, extra

**Triggers**

active

### Example

```html
<div class="field label border">
  <textarea></textarea>
  <label>Label</label>
</div>
```

### Triggers

#### To up/down a label

##### Method 1

Add/remove `active` class on label/textarea (the JS file of beer do this automatically).

```html
<div class="field label">
  <textarea></textarea>
  <label class="active">Label</label>
</div>

<div class="field label border">
  <textarea class="active"></textarea>
  <label class="active">Label</label>
</div>
```
##### Method 2

- Add `placehholder=" "` on textarea (a pure CSS solution).

```html
<div class="field label">
  <textarea placeholder=" "></textarea>
  <label>Label</label>
</div>
```

```html
<div class="field label border">
  <textarea placeholder=" "></textarea>
  <label>Label</label>
</div>
```

---

## Select

Selects display a list of choices on temporary surfaces.

### Element

```html
<div class="field">
  <select>...</select>
</div>
```

### Most used helpers

**Forms**

label, border, round, fill, prefix, suffix

**Sizes**

small, medium, large, extra

**Triggers**

active

### Example

```html
<div class="field label border">
  <select>
    <option>Item</option>
    <option>Item</option>
    <option>Item</option>
  </select>
  <label>Label</label>
</div>
```

### Triggers

#### To up/down a label

##### Method 1

Add/remove `active` class on label/select (the JS file of beer do this automatically).

```html
<div class="field label">
  <select>
    <option>Item</option>
    <option>Item</option>
    <option>Item</option>
  </select>
  <label class="active">Label</label>
</div>

<div class="field label border">
  <select class="active">
    <option>Item</option>
    <option>Item</option>
    <option>Item</option>
  </select>
  <label class="active">Label</label>
</div>
```

---

## Checkbox

Checkboxes allow users to select one or more items from a set. Checkboxes can turn an option on or off.

### Element

```html
<label class="checkbox">
  <input type="checkbox">
  <span></span>
</label>
```

### Most used helpers

**Sizes**

small, medium, large, extra

### Example

```html
<label class="checkbox">
  <input type="checkbox">
  <span></span>
</label>

<label class="checkbox">
  <input type="checkbox">
  <span>Click here</span>
</label>

<label class="checkbox icon">
  <input type="checkbox">
  <span>
    <i>close</i>
    <i>done</i>
  </span>
</label>

<nav>
  <label class="checkbox">
    <input type="checkbox">
    <span>Item 1</span>
  </label>
  <label class="checkbox">
    <input type="checkbox">
    <span>Item 2</span>
  </label>
  <label class="checkbox">
    <input type="checkbox">
    <span>Item 3</span>
  </label>
</nav>
```

### In field elements example

```html
<div class="field middle-align">
  <nav>
    <label class="checkbox">
      <input type="checkbox">
      <span>Item 1</span>
    </label>
    <label class="checkbox">
      <input type="checkbox">
      <span>Item 2</span>
    </label>
    <label class="checkbox">
      <input type="checkbox">
      <span>Item 3</span>
    </label>
  </nav>
</div>
```

### Indeterminate state example

This is set using the indeterminate property via JavaScript (it cannot be set using an HTML attribute) https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/checkbox#indeterminate_state_checkboxes:

```js
document.getElementById(elementId).indeterminate = true;
```

---

## Radio

Radio buttons allow users to select one option from a set.

### Element

```html
<label class="radio">
  <input type="radio">
  <span></span>
</label>
```

### Most used helpers

**Sizes**

small, medium, large, extra

### Example

```html
<label class="radio">
  <input type="radio">
  <span></span>
</label>

<label class="radio">
  <input type="radio">
  <span>Click here</span>
</label>

<label class="radio icon">
  <input type="radio">
  <span>
    <i>close</i>
    <i>done</i>
  </span>
</label>

<nav>
  <label class="radio">
    <input type="radio">
    <span>Item 1</span>
  </label>
  <label class="radio">
    <input type="radio">
    <span>Item 2</span>
  </label>
  <label class="radio">
    <input type="radio">
    <span>Item 3</span>
  </label>
</nav>
```

### In field elements example

```html
<div class="field middle-align">
  <nav>
    <label class="radio">
      <input type="radio">
      <span>Item 1</span>
    </label>
    <label class="radio">
      <input type="radio">
      <span>Item 2</span>
    </label>
    <label class="radio">
      <input type="radio">
      <span>Item 3</span>
    </label>
  </nav>
</div>
```

---

## Switch

Switches toggle the state of a single item on or off.

### Element

```html
<label class="switch">
  <input type="checkbox">
  <span></span>
</label>
```

### Example

```html
<label class="switch">
  <input type="checkbox">
  <span></span>
</label>

<nav>
  <div class="max">
    <h6>Title</h6>
    <div>Complementary text</div>
  </div>
  <label class="switch">
    <input type="checkbox">
    <span></span>
  </label>
</nav>
```

### With icons

```html
<label class="switch icon">
  <input type="checkbox">
  <span>
    <i>wifi</i>
  </span>
</label>

<label class="switch icon">
  <input type="checkbox">
  <span>
    <i>close</i>
    <i>done</i>
  </span>
</label>
```

### In field elements example

```html
<div class="field middle-align">
  <nav>
    <div class="max">
      <h6>Title</h6>
      <div>Complementary text</div>
    </div>
    <label class="switch">
      <input type="checkbox">
      <span></span>
    </label>
  </nav>
</div>
```

---

## Slider

Sliders let users make selections from a range of values. Default range is 0-100.

### Element

```html
<div class="slider">
  <input type="range">
  <span></span>
</div>
```

### Example

```html
<div class="slider">
  <input type="range">
  <span></span>
</div>

<div class="slider">
  <input type="range" min="4" max="8">
  <span></span>
</div>
```

### Value indicator example

```html
<div class="slider">
  <input type="range">
  <span></span>
  <div class="tooltip"></div>
</div>
```

### Inset icon example

The icon will show only with `medium`, `large` or `extra` helpers.

```html
<div class="slider medium">
  <input type="range">
  <span>
    <i>sunny</i>
  </span>
</div>
```

### In field elements example

```html
<div class="field middle-align">
  <div class="slider">
    <input type="range">
    <span></span>
  </div>
</div>
```

### Custom slider example

```html
<article>
  <div class="slider max">
    <input type="range">
    <span></span>
  </div>
<article>
```

---

## Chip

Chips are compact elements that represent an input, attribute, or action.

### Element

```html
<button class="chip">...</button>
<a class="chip">...</a>
```

### Most used helpers

**Colors**

fill, primary, secondary, tertiary

**Directions**

horizontal, vertical

**Forms**

border, circle, square, round, no-round, left-round, right-round, top-round, bottom-round

**Sizes**

small, medium, large


### Example

```html
<button class="chip">Chip</button>

<button class="chip">
  <i>home</i>
  <span>Chip</span>
</button>
```

---
