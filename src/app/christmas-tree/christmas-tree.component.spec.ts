import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChristmasTreeComponent } from './christmas-tree.component';
import { GREETINGS } from './greetings';

describe('ChristmasTreeComponent', () => {
  let fixture: ComponentFixture<ChristmasTreeComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    // Reduced motion shows the finished tree straight away
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    fixture = TestBed.createComponent(ChristmasTreeComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 100)); // ResizeObserver
    fixture.detectChanges();
  });

  it('puts one present under the tree for each greeting', () => {
    expect(GREETINGS.length).toBe(12);
    expect(host.querySelectorAll('.gift').length).toBe(12);
  });

  it('shows a different greeting for every present and closes again', () => {
    const dialog = host.querySelector('dialog')!;
    const shown: string[] = [];
    host.querySelectorAll<HTMLButtonElement>('.gift').forEach((gift) => {
      gift.click(); // no detectChanges(): the text must be there as the dialog opens
      expect(dialog.open).toBeTrue();
      shown.push(dialog.querySelector('p')!.textContent!);
      dialog.querySelector<HTMLButtonElement>('.close')!.click();
      expect(dialog.open).toBeFalse();
    });
    // The presents are shuffled, so only the set of greetings is fixed
    expect(shown.sort()).toEqual([...GREETINGS].sort());
  });
});
