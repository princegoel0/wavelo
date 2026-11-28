// Compiled by `npm run verify:angular` with the Angular compiler, in the same mode an
// application uses: nothing here imports `@angular/compiler` at runtime, so the import of
// `LoaderComponent` only resolves if the shipped package carries a real component
// declaration. It is the shape docs/FRAMEWORKS.md tells consumers to write.
import { Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { LoaderComponent } from '@wavelo/angular';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [LoaderComponent],
  template: `
    <wavelo-loader type="ring" label="Loading data" [size]="48" />
    <wavelo-loader type="ring" [paused]="true" />
    <wavelo-loader type="ring" [paused]="false" />
    <wavelo-loader type="ring" [paused]="'true'" />
    <wavelo-loader type="ring" [paused]="'false'" />
    <wavelo-loader type="ring" [paused]="'0'" />
    <wavelo-loader type="ring" [paused]="''" />
  `
})
export class Screen {}

bootstrapApplication(Screen);
