import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { NotFoundNavigationService } from './not-found-navigation.service';

describe('NotFoundNavigationService', () => {
  it('shows the not-found page without changing the location', () => {
    const navigateByUrl = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { navigateByUrl } }],
    });

    TestBed.inject(NotFoundNavigationService).showNotFound();

    expect(navigateByUrl).toHaveBeenCalledWith('/not-found', { skipLocationChange: true });
  });
});
