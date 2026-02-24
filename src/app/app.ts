<<<<<<< HEAD
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
=======
import { Component, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
>>>>>>> 38bdd5c1bc4422b6a59e246ea72f2a66cedfde6b

@Component({
  selector: 'app-root',
  standalone: true,
<<<<<<< HEAD
  imports: [RouterOutlet],
  templateUrl: './app.html'
})
export class AppComponent {}
=======
  imports: [ButtonModule],
  templateUrl: './app.html',
  styleUrls: ['./app.css']
})
export class App {
  protected readonly title = signal('ERP');
}
>>>>>>> 38bdd5c1bc4422b6a59e246ea72f2a66cedfde6b
