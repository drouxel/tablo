import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-brand',
  templateUrl: './brand.html',
  styleUrl: './brand.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Brand {}
